import { Button as Jump } from "../../preview/ui/button";
import { draftQuery, profileQuery } from "../private-queries";
import { AIPanel } from "../ai/Panel";
import { useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import {
  checked,
  ApiFailure,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { TrainingContentEditor } from "./TrainingContentEditor";
import { NutritionContentEditor } from "./NutritionContentEditor";
import { NutritionSummary } from "./NutritionDetails";
import { addDays } from "./types";
import {
  businessToday,
  normalizePlan,
  type Draft,
  type Preview,
  type Version,
} from "./types";
const metaSchema = z.object({
  name: z.string().trim().min(1).max(200),
  startsOn: z.string(),
  endsOn: z.string(),
});
const meta = (draft: Draft) => ({
  name: draft.name,
  startsOn: draft.startsOn ?? "",
  endsOn: draft.endsOn ?? "",
});
export function DraftPage() {
  const me = useLoaderData<Identity>();
  const { draftId = "" } = useParams();
  return <DraftContent key={`${me.id}:${draftId}`} draftId={draftId} />;
}
function DraftContent({ draftId }: { draftId: string }) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [blocked, setBlocked] = useState<unknown>();
  const query = useQuery({
    ...draftQuery(me.id, draftId),
    enabled: !blocked,
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch, !blocked);
  return (
    <section className="card home">
      <h1>
        {query.data?.kind === "nutrition" ? "营养计划草稿" : "训练计划草稿"}
      </h1>
      <ErrorNotice error={blocked ?? query.error} />
      {!blocked && !isAccessFailure(query.error) && query.data?.origin && (
        <section aria-label="复盘建议来源">
          <h2>复盘建议来源</h2>
          <p>
            {query.data.origin.mode === "sample"
              ? "演示样例建议，非真实模型"
              : "真实模型建议，待教练审核"}{" "}
            · {query.data.origin.model}
          </p>
          <p>
            {query.data.origin.periodStart}—{query.data.origin.periodEnd}
          </p>
          <p>{query.data.origin.instruction}</p>
          <p>新草稿仍需补齐日期、资源与安排，再通过正常预览和交付。</p>
          <Link
            to={`/coach/students/${query.data.studentId}/progress?relationshipId=${query.data.relationshipId}&stageReviewId=${query.data.origin.reviewId}&days=${query.data.origin.periodStart === addDays(query.data.origin.periodEnd, -6) ? 7 : 30}`}
          >
            核对原阶段复盘
          </Link>
        </section>
      )}
      {query.isPending && <p role="status">正在载入草稿…</p>}
      {!blocked && !isAccessFailure(query.error) && query.data && (
        <DraftEditor
          draft={query.data}
          reload={query.refetch}
          unavailable={(error) => {
            setBlocked(error);
            cache.removeQueries({ queryKey: ["plan-draft", me.id, draftId] });
          }}
        />
      )}
    </section>
  );
}
function DraftEditor({
  draft,
  reload,
  unavailable,
}: {
  draft: Draft;
  reload: () => Promise<{ data?: Draft }>;
  unavailable: (error: unknown) => void;
}) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery(
    profileQuery(me.id, draft.studentId, draft.relationshipId),
  );
  const [baseline, setBaseline] = useState(draft);
  const [content, setContent] = useState(() => normalizePlan(draft));
  const [savedContent, setSavedContent] = useState(() => normalizePlan(draft));
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [delivered, setDelivered] = useState<Version>();
  const [review, setReview] = useState("");
  const [params] = useSearchParams();
  const [replaceVersionId, setReplaceVersionId] = useState(
    params.get("replaceVersionId") ?? "",
  );
  const versions = useInfiniteQuery({
    queryKey: ["plan-versions", me.id, draft.studentId, draft.relationshipId],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/plan-versions", {
          params: {
            path: { studentId: draft.studentId },
            query: {
              relationshipId: draft.relationshipId,
              cursor: pageParam ?? undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(versions.refetch);
  const [templateId, setTemplateId] = useState("");
  const [copyDay, setCopyDay] = useState(draft.startsOn ?? businessToday());
  const [copySource, setCopySource] = useState(
    draft.kind === "nutrition"
      ? ((draft.content?.days ?? []).find((day) => day.day)?.day ?? "")
      : "",
  );
  const [copyTarget, setCopyTarget] = useState(
    addDays(draft.startsOn ?? businessToday(), 1),
  );
  const requestKey = useRequestKey();
  const templateCopyKey = useRequestKey();
  const nutritionCopyKey = useRequestKey();
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { isDirty: metaDirty, isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(metaSchema),
    defaultValues: meta(draft),
  });
  const startsOn = useWatch({ control, name: "startsOn" });
  const dirty =
    metaDirty || JSON.stringify(content) !== JSON.stringify(savedContent);
  const locked = Boolean(delivered || draft.publishedVersionId);
  const mismatch = draft.revision !== baseline.revision;
  const templates = useInfiniteQuery({
    queryKey: ["workout-templates", me.id],
    enabled: draft.kind === "training",
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/workout-templates", {
          params: { query: { cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const fail = (reason: unknown) => {
    setError(reason);
    if (isAccessFailure(reason)) unavailable(reason);
  };
  const adopt = (updated: Draft) => {
    setBaseline(updated);
    const value = normalizePlan(updated);
    setContent(value);
    setSavedContent(value);
    reset(meta(updated));
    cache.setQueryData(["plan-draft", me.id, draft.id], updated);
    setPreview(undefined);
  };
  return (
    <>
      <p>
        <Link
          to={`/coach/students/${draft.studentId}/plans?relationshipId=${draft.relationshipId}`}
        >
          返回学员计划
        </Link>{" "}
        · <Link to="/coach/templates">私人训练模板</Link>
        {!profile.error && profile.data?.basic.displayName && (
          <span className="ml-4 font-medium text-foreground">
            {profile.data.basic.displayName}
          </span>
        )}
      </p>
      <p>
        草稿仅你可见。先保存，再预览资料、日期、动作及变更影响，最后明确确认交付。
      </p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      {locked && <p>计划已交付。已交付内容保持只读。</p>}
      {(delivered?.id || draft.publishedVersionId) && (
        <p>
          <Link
            to={`/coach/plan-versions/${delivered?.id ?? draft.publishedVersionId}`}
          >
            查看已交付版本
          </Link>
        </p>
      )}
      <nav
        aria-label="草稿定位"
        className="sticky top-0 z-10 flex items-center gap-2 overflow-x-auto border-b bg-background py-2 whitespace-nowrap"
      >
        <Jump variant="ghost" size="sm" asChild>
          <a href="#draft-meta">基本信息</a>
        </Jump>
        {("sessions" in content ? content.sessions : content.days).map(
          (item, i) => (
            <Jump variant="outline" size="sm" asChild key={item.id}>
              <a href={"#entry-" + item.id}>
                {draft.kind === "training" ? "训练" : "营养日"} {i + 1}
                {item.day ? " · " + item.day.slice(5) : ""}
              </a>
            </Jump>
          ),
        )}
        {!locked && (
          <>
            <Jump variant="secondary" size="sm" asChild>
              <a href="#save-plan">保存与辅助</a>
            </Jump>
            <Jump size="sm" asChild>
              <a href="#delivery">交付设置</a>
            </Jump>
          </>
        )}
      </nav>
      {mismatch && !locked && (
        <p role="alert">
          服务器已有新的草稿修订，输入已保留，请核对后重新载入。
        </p>
      )}
      {draft.resourceWarnings.length > 0 && (
        <p role="alert">
          部分公共条目已停用或更新。可以保存草稿，交付前必须重新选择。
        </p>
      )}
      <form
        id="draft-meta"
        className="scroll-mt-16"
        onSubmit={handleSubmit(async (values) => {
          setError(undefined);
          setNotice("");
          setPreview(undefined);
          try {
            const updated = checked(
              await api.PUT("/api/v1/drafts/{draftId}", {
                params: {
                  path: { draftId: draft.id },
                  header: { "X-FitNourish-Request": "web" },
                },
                body: (() => {
                  const common = {
                    ...values,
                    startsOn: values.startsOn || null,
                    endsOn: values.endsOn || null,
                    relationshipId: baseline.relationshipId,
                    revision: baseline.revision,
                  };
                  if (baseline.kind === "training" && "sessions" in content)
                    return { ...common, kind: "training" as const, content };
                  if (baseline.kind === "nutrition" && "days" in content)
                    return { ...common, kind: "nutrition" as const, content };
                  throw new Error("Plan content does not match its kind");
                })(),
              }),
            );
            adopt(updated);
            setNotice("草稿已保存，尚未交付。");
          } catch (reason) {
            fail(reason);
          }
        })}
      >
        <fieldset
          disabled={locked || isSubmitting || busy}
          className="step-fields"
        >
          <div className="form-line">
            <Input
              id="draft-name"
              label="计划名称"
              required
              maxLength={200}
              {...register("name")}
            />
            <Input
              id="draft-start"
              label="计划开始日期"
              type="date"
              {...register("startsOn")}
            />
            <Input
              id="draft-end"
              label="计划结束日期"
              type="date"
              {...register("endsOn")}
            />
          </div>
          {baseline.kind === "training" && "sessions" in content && (
            <TrainingContentEditor
              value={content}
              onChange={(changed) => {
                setContent(changed);
                setPreview(undefined);
              }}
              references={baseline.exerciseReferences}
              day={startsOn || businessToday()}
            />
          )}
          {baseline.kind === "nutrition" && "days" in content && (
            <NutritionContentEditor
              value={content}
              onChange={(changed) => {
                setContent(changed);
                setPreview(undefined);
              }}
              references={baseline.foodReferences}
              day={startsOn || businessToday()}
            />
          )}
          {Object.values(errors).length > 0 && (
            <p role="alert">请填写有效的计划名称。</p>
          )}
          <div
            id="save-plan"
            className="scroll-mt-16 flex items-center justify-between gap-3 border-t pt-4"
          >
            <span className="text-muted-foreground">
              {locked
                ? "已交付"
                : isSubmitting
                  ? "保存中…"
                  : dirty
                    ? "有未保存的更改"
                    : "已保存"}{" "}
              · 修订 {baseline.revision}
            </span>
            <Button>保存草稿</Button>
          </div>
        </fieldset>
      </form>
      {!locked && (
        <AIPanel
          draft={baseline}
          dirty={dirty}
          disabled={busy || isSubmitting || mismatch}
          replaceVersionId={replaceVersionId}
          adopt={adopt}
          lockEditor={setBusy}
          unavailable={unavailable}
        />
      )}
      {!locked && (
        <>
          <Button
            variant="ghost"
            className="text-destructive"
            disabled={busy || isSubmitting || mismatch}
            onClick={async () => {
              if (
                !window.confirm(
                  "确定丢弃这份草稿及未保存输入？学员不会收到该草稿。",
                )
              )
                return;
              setBusy(true);
              setError(undefined);
              try {
                checked(
                  await api.DELETE("/api/v1/drafts/{draftId}", {
                    params: {
                      path: { draftId: draft.id },
                      query: { revision: baseline.revision },
                      header: { "X-FitNourish-Request": "web" },
                    },
                  }),
                );
                cache.removeQueries({
                  queryKey: ["plan-draft", me.id, draft.id],
                  exact: true,
                });
                await navigate(
                  `/coach/students/${draft.studentId}/plans?relationshipId=${draft.relationshipId}`,
                );
              } catch (reason) {
                fail(reason);
              } finally {
                setBusy(false);
              }
            }}
          >
            丢弃草稿
          </Button>
          <Button
            disabled={busy || isSubmitting}
            onClick={async () => {
              if (
                dirty &&
                !window.confirm("重新载入会替换未保存输入，确定继续？")
              )
                return;
              const result = await reload();
              if (result.data) {
                adopt(result.data);
                setError(undefined);
                setNotice("");
              }
            }}
          >
            重新载入草稿版本
          </Button>
          {baseline.kind === "training" && (
            <section>
              <h2>从私人模板添加训练</h2>
              <ErrorNotice error={templates.error} />
              <label htmlFor="draft-template">选择私人模板</label>
              <select
                id="draft-template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
              >
                <option value="">请选择模板</option>
                {templates.data?.pages
                  .flatMap((p) => p.items)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                      {t.resourceWarnings.length ? "（需替换资源）" : ""}
                    </option>
                  ))}
              </select>
              {templates.hasNextPage && (
                <Button
                  disabled={templates.isFetchingNextPage}
                  onClick={() => void templates.fetchNextPage()}
                >
                  更多模板
                </Button>
              )}
              <Input
                id="template-copy-day"
                label="模板训练日期"
                type="date"
                value={copyDay}
                onChange={(e) => setCopyDay(e.target.value)}
              />
              <Button
                disabled={
                  dirty || busy || isSubmitting || !templateId || !copyDay
                }
                onClick={async () => {
                  setBusy(true);
                  setError(undefined);
                  try {
                    const body = {
                      draftRevision: baseline.revision,
                      templateId,
                      day: copyDay,
                    };
                    const updated = checked(
                      await api.POST("/api/v1/drafts/{draftId}/from-template", {
                        params: {
                          path: { draftId: draft.id },
                          header: { "X-FitNourish-Request": "web" },
                        },
                        headers: {
                          "Idempotency-Key": templateCopyKey.keyFor(body),
                        },
                        body,
                      }),
                    );
                    adopt(updated);
                    templateCopyKey.resetKey();
                    setNotice("模板已复制，原模板保持不变。");
                  } catch (reason) {
                    fail(reason);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                复制模板到此日期
              </Button>
              {dirty && <p>有未保存的更改，请先保存再复制模板或预览。</p>}
            </section>
          )}
          {baseline.kind === "nutrition" && (
            <section>
              <h2>复制营养日</h2>
              <p>
                先保存当前更改。复制到独立日期，不覆盖已有日期；交付前核对计划起止日期。
              </p>
              <label htmlFor="nutrition-copy-source">复制来源日期</label>
              <select
                id="nutrition-copy-source"
                value={copySource}
                onChange={(e) => setCopySource(e.target.value)}
              >
                <option value="">请选择已保存的日期</option>
                {baseline.content?.days
                  ?.filter((day) => day.day)
                  .map((day) => (
                    <option key={day.id} value={day.day!}>
                      {day.day}
                    </option>
                  ))}
              </select>
              <Input
                id="nutrition-copy-target"
                label="复制目标日期"
                type="date"
                value={copyTarget}
                onChange={(e) => setCopyTarget(e.target.value)}
              />
              <Button
                disabled={
                  dirty ||
                  busy ||
                  isSubmitting ||
                  !copySource ||
                  !copyTarget ||
                  copySource === copyTarget
                }
                onClick={async () => {
                  setBusy(true);
                  setError(undefined);
                  try {
                    const body = {
                      draftRevision: baseline.revision,
                      sourceDay: copySource,
                      targetDay: copyTarget,
                    };
                    const updated = checked(
                      await api.POST(
                        "/api/v1/drafts/{draftId}/nutrition-days/copy",
                        {
                          params: {
                            path: { draftId: draft.id },
                            header: { "X-FitNourish-Request": "web" },
                          },
                          headers: {
                            "Idempotency-Key": nutritionCopyKey.keyFor(body),
                          },
                          body,
                        },
                      ),
                    );
                    adopt(updated);
                    nutritionCopyKey.resetKey();
                    setNotice("营养日已复制，来源日期保持不变。");
                  } catch (reason) {
                    fail(reason);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                复制营养日到目标日期
              </Button>
            </section>
          )}
          <section id="delivery" className="delivery scroll-mt-16">
            <h2>交付设置</h2>
            <label htmlFor="replace-version">替换原版本</label>
            <select
              id="replace-version"
              value={replaceVersionId}
              onChange={(event) => {
                setReplaceVersionId(event.target.value);
                setPreview(undefined);
              }}
            >
              <option value="">首次交付／不替换</option>
              {replaceVersionId &&
                !versions.data?.pages.some((page) =>
                  page.items.some((version) => version.id === replaceVersionId),
                ) && (
                  <option value={replaceVersionId}>
                    复制来源版本（请核对）
                  </option>
                )}
              {versions.data?.pages
                .flatMap((page) => page.items)
                .filter(
                  (version) =>
                    version.kind === draft.kind &&
                    version.effectiveFrom &&
                    version.effectiveTo &&
                    version.effectiveTo >= businessToday(),
                )
                .map((version) => (
                  <option key={version.id} value={version.id}>
                    {version.name} · {version.effectiveFrom}—
                    {version.effectiveTo}
                  </option>
                ))}
            </select>
            <ErrorNotice error={versions.error} />
            {versions.hasNextPage && (
              <Button
                disabled={versions.isFetchingNextPage}
                onClick={() => void versions.fetchNextPage()}
              >
                更多原版本
              </Button>
            )}
            <p>
              只替换所选同类版本，从草稿起始日截断原版本后续安排。新版本较短时旧安排不会恢复；其他未来版本若冲突须先处理。
            </p>
            <label htmlFor="plan-risk">
              已知限制或过敏的处理说明（有相关情况时必填）
            </label>
            <textarea
              id="plan-risk"
              maxLength={1000}
              value={review}
              onChange={(e) => {
                setReview(e.target.value);
                setPreview(undefined);
              }}
            />
            <Button
              variant="default"
              disabled={
                dirty || mismatch || busy || isSubmitting || !baseline.startsOn
              }
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                setPreview(undefined);
                try {
                  setPreview(
                    checked(
                      await api.POST("/api/v1/drafts/{draftId}/preview", {
                        params: {
                          path: { draftId: draft.id },
                          header: { "X-FitNourish-Request": "web" },
                        },
                        body: {
                          draftRevision: baseline.revision,
                          effectiveFrom: baseline.startsOn!,
                          replaceVersionId: replaceVersionId || null,
                          riskAcknowledgement: review.trim() || null,
                        },
                      }),
                    ),
                  );
                } catch (reason) {
                  fail(reason);
                } finally {
                  setBusy(false);
                }
              }}
            >
              预览交付
            </Button>
            {!baseline.startsOn && <p>交付前需要填写起止日期并保存草稿。</p>}
          </section>
          {preview && !dirty && (
            <section aria-label="交付预览">
              <h2>确认交付预览</h2>
              <p>
                学员：
                {preview.profileSnapshot.basic.displayName ?? "尚未填写昵称"} ·
                生效日：{preview.effectiveFrom} · 档案体重：
                {preview.profileSnapshot.basic.weightKg ?? "暂无"} kg
              </p>
              {preview.nutritionSummary?.map((summary, index) => (
                <NutritionSummary key={index} summary={summary} />
              ))}
              <ul>
                {preview.changes.map((change, index) => (
                  <li key={index}>
                    {change.date} · {change.description} ·{" "}
                    {change.action === "remove"
                      ? "移除原安排"
                      : change.action === "replace"
                        ? "替换安排"
                        : "新增安排"}
                  </li>
                ))}
              </ul>
              {preview.conflicts.map((conflict, index) => (
                <p role="alert" key={index}>
                  {conflict.message}
                  {conflict.fields &&
                    ` ${Object.values(conflict.fields).flat().join("、")}`}
                </p>
              ))}
              {preview.previewId && (
                <>
                  <p>确认后学员可见，计划及本次档案快照保持不变。</p>
                  <Button
                    disabled={busy || mismatch}
                    onClick={async () => {
                      setBusy(true);
                      setError(undefined);
                      try {
                        const body = {
                          previewId: preview.previewId!,
                          draftRevision: baseline.revision,
                        };
                        const result = checked(
                          await api.POST("/api/v1/drafts/{draftId}/deliver", {
                            params: {
                              path: { draftId: draft.id },
                              header: {
                                "X-FitNourish-Request": "web",
                                "Idempotency-Key": requestKey.keyFor(body),
                              },
                            },
                            body,
                          }),
                        );
                        setDelivered(result);
                        setPreview(undefined);
                        setNotice("");
                        cache.setQueryData(["plan-draft", me.id, draft.id], {
                          ...baseline,
                          publishedVersionId: result.id,
                        });
                        await cache.invalidateQueries({
                          queryKey: ["calendar", me.id, draft.studentId],
                        });
                        await cache.invalidateQueries({
                          queryKey: ["plan-versions", me.id, draft.studentId],
                        });
                      } catch (reason) {
                        if (reason instanceof ApiFailure) setPreview(undefined);
                        fail(reason);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    确认交付给学员
                  </Button>
                </>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
