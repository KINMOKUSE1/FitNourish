import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import {TemplateWorkbench} from "./TemplateWorkbench";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "../../preview/ui/dialog";
import { entries, type Entry, type Template } from "./types";
const schema = z.object({ name: z.string().trim().min(1).max(200) });
export function TemplatesPage() {
  const me = useLoaderData<Identity>();
  return <TemplateContent key={me.id} />;
}
function TemplateContent() {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [selected, setSelected] = useState<Template>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const prefix = ["workout-templates", me.id];
  const query = useInfiniteQuery({
    queryKey: prefix,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/workout-templates", {
          params: { query: { cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(query.refetch);
  const fresh =
    query.data?.pages
      .flatMap((p) => p.items)
      .find((t) => t.id === selected?.id) ?? selected;
  const failed = (reason: unknown) => {
    setError(reason);
    if (isAccessFailure(reason)) setEditing(false);
  };
  return (
    <section className="card home templates-page">
      <h1>私人训练模板</h1>

      <ErrorNotice error={error ?? query.error} />
      {notice && <p role="status">{notice}</p>}
      {!isAccessFailure(error ?? query.error) && (
        <>
          <Button
            variant="default"
            onClick={() => {
              setSelected(undefined);
              setEditing(true);
              setNotice("");
              setError(undefined);
            }}
          >
            新建模板
          </Button>
          {query.isPending && <p role="status">正在载入模板…</p>}
          {query.data?.pages.every((p) => p.items.length === 0) && (
            <div className="rounded-xl border border-dashed px-5 py-16 text-center">
              <h2>还没有私人模板。</h2>
              <p>
                把常用动作、组次和休息时间存为模板，编排训练时可以按日期添加。
              </p>
            </div>
          )}
          <div className="library-results">
            {query.data?.pages
              .flatMap((p) => p.items)
              .map((template) => (
                <article className="panel" key={template.id}>
                  <h2>{template.name}</h2>
                  <p>
                    {template.content?.exercises?.length ?? 0} 个动作 · 修订{" "}
                    {template.revision}
                  </p>
                  {template.resourceWarnings.length > 0 && (
                    <p role="alert">包含停用或已更新的动作，复用时需要替换。</p>
                  )}
                  <div className="actions">
                    <Button
                      onClick={() => {
                        setSelected(template);
                        setEditing(true);
                        setError(undefined);
                        setNotice("");
                      }}
                    >
                      编辑模板
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={async () => {
                        if (
                          !window.confirm(
                            "删除此私人模板？已复制的安排将保留。",
                          )
                        )
                          return;
                        setBusy(true);
                        try {
                          checked(
                            await api.DELETE(
                              "/api/v1/workout-templates/{templateId}",
                              {
                                params: {
                                  path: { templateId: template.id },
                                  query: { revision: template.revision },
                                  header: { "X-FitNourish-Request": "web" },
                                },
                              },
                            ),
                          );
                          if (selected?.id === template.id) setEditing(false);
                          await cache.invalidateQueries({ queryKey: prefix });
                          setNotice("模板已删除，已复制的安排保留。");
                        } catch (reason) {
                          failed(reason);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      删除模板
                    </Button>
                  </div>
                </article>
              ))}
          </div>
          {query.hasNextPage && (
            <Button
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              更多私人模板
            </Button>
          )}
          <Dialog open={editing} onOpenChange={setEditing}><DialogContent className="desk template-editor-dialog w-[94vw] max-h-[92dvh] overflow-y-auto sm:max-w-6xl"><DialogTitle className="sr-only">{selected?"编辑训练模板":"新建训练模板"}</DialogTitle><DialogDescription className="sr-only">从动作库选择并编排组目标</DialogDescription>
          {editing && (
            <>
              <TemplateEditor
                key={selected?.id ?? "new"}
                item={fresh}
                failed={failed}
                saved={async (template) => {
                  setSelected(template);
                  await cache.invalidateQueries({ queryKey: prefix });
                  setNotice("模板已保存。");
                }}
              />
            </>
          )}</DialogContent></Dialog>
        </>
      )}
    </section>
  );
}
function TemplateEditor({
  item,
  saved,
  failed,
}: {
  item?: Template;
  saved: (template: Template) => Promise<void>;
  failed: (error: unknown) => void;
}) {
  const [baseline, setBaseline] = useState(item);
  const [value, setValue] = useState<Entry[]>(() =>
    entries(item?.content?.exercises),
  );
  const [error, setError] = useState<unknown>();
  const [references, setReferences] = useState(item?.exerciseReferences ?? []);
  const key = useRequestKey();
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: item?.name ?? "" },
  });
  const adopt = (template: Template) => {
    setBaseline(template);
    reset({ name: template.name });
    setValue(entries(template.content?.exercises));
    setReferences(template.exerciseReferences);
    setError(undefined);
  };
  return (
    <article className="template-editor">
      <h2>{item ? "编辑私人模板" : "新建私人模板"}</h2>
      <ErrorNotice error={error} />
      {item && baseline?.revision !== item.revision && (
        <p role="alert">模板已有新修订，当前输入已保留，请明确重载后核对。</p>
      )}
      <form
        onSubmit={handleSubmit(async (meta) => {
          setError(undefined);
          try {
            const body = { ...meta, content: { exercises: value } };
            const template = baseline
              ? checked(
                  await api.PUT("/api/v1/workout-templates/{templateId}", {
                    params: {
                      path: { templateId: baseline.id },
                      header: { "X-FitNourish-Request": "web" },
                    },
                    body: { ...body, revision: baseline.revision },
                  }),
                )
              : checked(
                  await api.POST("/api/v1/workout-templates", {
                    params: { header: { "X-FitNourish-Request": "web" } },
                    headers: { "Idempotency-Key": key.keyFor(body) },
                    body,
                  }),
                );
            adopt(template);
            key.resetKey();
            await saved(template);
          } catch (reason) {
            setError(reason);
            if (isAccessFailure(reason)) failed(reason);
          }
        })}
      >
        <fieldset className="step-fields" disabled={isSubmitting}>
          <Input
            id="template-name"
            label="模板名称"
            required
            maxLength={200}
            {...register("name")}
          />
          <TemplateWorkbench
            value={value}
            onChange={setValue}
            references={references}
          />
          {errors.name && <p role="alert">请输入模板名称。</p>}
          <Button>保存模板</Button>
        </fieldset>
      </form>
      {baseline && !!error && (
        <Button
          onClick={async () => {
            if (!window.confirm("重新载入会替换未保存的模板输入，确定继续？"))
              return;
            try {
              const latest = checked(
                await api.GET("/api/v1/workout-templates/{templateId}", {
                  params: { path: { templateId: baseline.id } },
                }),
              );
              adopt(latest);
            } catch (reason) {
              setError(reason);
              if (isAccessFailure(reason)) failed(reason);
            }
          }}
        >
          重新载入模板版本
        </Button>
      )}
    </article>
  );
}
