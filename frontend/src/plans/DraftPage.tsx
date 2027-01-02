import { Button as Jump } from "../../preview/ui/button";
import {
  ArrowLeft,
  MoreHorizontal,
  Sparkles,
  Send,
  Save,
  Settings2,
  CalendarDays,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "../../preview/ui/dropdown-menu";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import { draftQuery, profileQuery } from "../private-queries";
import { AIPanel } from "../ai/Panel";
import type { PlanFix } from "./PlanBlockers";
import { DeliveryPanel } from "./DeliveryPanel";
import { useRef, useState } from "react";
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
    <section className="draft-page">
      {!query.data && <h1>计划草稿</h1>}
      <ErrorNotice error={blocked ?? query.error} />
      {!blocked && !isAccessFailure(query.error) && query.data?.origin && (
        <details className="draft-origin">
          <summary>查看复盘建议来源</summary>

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

          <Link
            to={`/coach/students/${query.data.studentId}/progress?relationshipId=${query.data.relationshipId}&stageReviewId=${query.data.origin.reviewId}&days=${query.data.origin.periodStart === addDays(query.data.origin.periodEnd, -6) ? 7 : 30}`}
          >
            核对原阶段复盘
          </Link>
        </details>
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
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [nutritionCopyOpen, setNutritionCopyOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [updateExisting, setUpdateExisting] = useState(
    Boolean(params.get("replaceVersionId")),
  );
  const [riskOpen, setRiskOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(Boolean(params.get("aiReviewId")));
  const [preview, setPreview] = useState<Preview>();
  const [delivered, setDelivered] = useState<Version>();
  const [review, setReview] = useState("");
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
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { isDirty: metaDirty, isSubmitting, errors },
  } = useForm({
    resolver: zodResolver(metaSchema),
    defaultValues: meta(draft),
  });
  const startsOn = useWatch({ control, name: "startsOn" });
  const endsOn = useWatch({ control, name: "endsOn" });
  const planName = useWatch({ control, name: "name" });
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
  const pendingFocus = useRef<string | null>(null);
  const knownRisks = [
    profile.data?.health.status === "known"
      ? profile.data.health.details || "已记录运动限制"
      : "",
    draft.kind === "nutrition" && profile.data?.diet.allergies === "known"
      ? profile.data.diet.allergyDetails || "已记录食物过敏"
      : "",
  ].filter(Boolean);
  function focusField(id: string) {
    pendingFocus.current = id;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const element = document.getElementById(id);
        element?.focus();
        element?.scrollIntoView({ block: "nearest" });
      });
    });
  }
  function restoreConflictFocus(event: { preventDefault: () => void }) {
    const target =
      pendingFocus.current && document.getElementById(pendingFocus.current);
    if (target) {
      event.preventDefault();
      target.focus();
      target.scrollIntoView({ block: "nearest" });
      pendingFocus.current = null;
    }
  }
  function resolvePlanConflict(target: PlanFix) {
    if (target === "profile") {
      setAiOpen(false);
      setDeliveryOpen(false);
      void navigate(
        `/coach/students/${draft.studentId}/profile?relationshipId=${draft.relationshipId}`,
      );
    } else if (target === "dates") {
      setAiOpen(false);
      setDeliveryOpen(false);
      setSettingsOpen(true);
      focusField("draft-start");
    } else {
      setAiOpen(false);
      setDeliveryOpen(true);
      if (target === "risk") setRiskOpen(true);
      if (target === "replacement") setUpdateExisting(true);
      focusField(target === "replacement" ? "delivery-plan" : "plan-risk");
    }
  }
  const previewDelivery = async () => {
    if (!baseline.startsOn || !baseline.endsOn) return;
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
              effectiveFrom: baseline.startsOn,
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
  };
  const deliverPlan = async () => {
    if (!preview?.previewId) return;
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
  };
  return (
    <div className="draft-editor">
      <header className="draft-context-heading">
        <Jump asChild size="icon-sm" variant="ghost">
          <Link
            to={`/coach/students/${draft.studentId}/plans?relationshipId=${draft.relationshipId}`}
            aria-label="返回学员计划"
            title="返回学员计划"
          >
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Jump>
        <div className="draft-plan-identity">
          <h1 title={planName}>{planName || "未命名计划"}</h1>
          <span>
            {draft.kind === "training" ? "训练计划" : "营养计划"} ·{" "}
            {locked ? "已交付" : "草稿"}
          </span>
        </div>
        <div className="draft-plan-period">
          <CalendarDays size={15} aria-hidden="true" />
          <span>
            {startsOn || "未设置"} — {endsOn || "未设置"}
          </span>
        </div>
        <Jump
          type="button"
          variant="ghost"
          size="sm"
          disabled={locked || busy || isSubmitting}
          onClick={() => setSettingsOpen(true)}
        >
          <Settings2 aria-hidden="true" />
          计划设置
        </Jump>
      </header>
      <ErrorNotice error={error} />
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
        className="draft-form"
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
          className="draft-editor-fields"
        >
          {baseline.kind === "training" && "sessions" in content && (
            <TrainingContentEditor
              value={content}
              onChange={(changed) => {
                setContent(changed);
                setPreview(undefined);
              }}
              references={baseline.exerciseReferences}
              day={startsOn || businessToday()}
              disabled={locked || busy || isSubmitting}
              onUseTemplate={() => {
                setCopyDay(startsOn || businessToday());
                setTemplateOpen(true);
              }}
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
              endDay={endsOn || undefined}
              disabled={locked || busy || isSubmitting}
              onCopyDay={(source) => {
                setCopySource(source);
                let target = addDays(source, 1);
                if ("days" in content) {
                  const arranged = new Set(content.days.map((day) => day.day));
                  while (arranged.has(target)) target = addDays(target, 1);
                }
                setCopyTarget(target);
                setNutritionCopyOpen(true);
              }}
            />
          )}
          {Object.values(errors).length > 0 && (
            <p role="alert">请填写有效的计划名称。</p>
          )}
        </fieldset>
      </form>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent
          className="desk plan-settings-dialog w-[min(520px,95vw)] sm:max-w-none"
          onOpenAutoFocus={restoreConflictFocus}
        >
          <DialogHeader>
            <DialogTitle>计划设置</DialogTitle>
            <DialogDescription className="sr-only">
              修改计划名称和日期
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              for (const key of ["name", "startsOn", "endsOn"] as const)
                setValue(key, String(values.get(key) ?? ""), {
                  shouldDirty: true,
                  shouldValidate: true,
                });
              setPreview(undefined);
              setSettingsOpen(false);
            }}
          >
            <fieldset
              disabled={locked || busy || isSubmitting}
              className="plan-settings-fields"
            >
              <Input
                id="draft-name"
                name="name"
                label="计划名称"
                required
                maxLength={200}
                defaultValue={planName}
              />
              <div className="plan-settings-dates">
                <Input
                  id="draft-start"
                  name="startsOn"
                  label="开始日期"
                  type="date"
                  defaultValue={startsOn}
                />
                <Input
                  id="draft-end"
                  name="endsOn"
                  label="结束日期"
                  type="date"
                  defaultValue={endsOn}
                />
              </div>
              <div className="plan-settings-actions">
                <Jump
                  type="button"
                  variant="outline"
                  onClick={() => setSettingsOpen(false)}
                >
                  取消
                </Jump>
                <Jump type="submit">应用更改</Jump>
              </div>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
      {!locked && (
        <Sheet open={aiOpen} onOpenChange={setAiOpen}>
          <SheetContent
            className="desk ai-draft-sheet w-[min(760px,100vw)] sm:max-w-none gap-0 p-0"
            onCloseAutoFocus={(event) => {
              if (deliveryOpen) event.preventDefault();
              else restoreConflictFocus(event);
            }}
          >
            <SheetHeader className="border-b px-5 py-4 pr-14">
              <SheetTitle>AI 辅助起草</SheetTitle>
              <SheetDescription>
                {baseline.name} ·{" "}
                {baseline.kind === "training" ? "训练计划" : "营养计划"}
              </SheetDescription>
            </SheetHeader>
            <AIPanel
              expanded
              draft={baseline}
              dirty={dirty}
              disabled={busy || isSubmitting || mismatch}
              replaceVersionId={replaceVersionId}
              adopt={adopt}
              lockEditor={setBusy}
              unavailable={unavailable}
              onResolveConflict={resolvePlanConflict}
            />
          </SheetContent>
        </Sheet>
      )}
      {!locked && (
        <>
          {baseline.kind === "training" && (
            <Dialog open={templateOpen} onOpenChange={setTemplateOpen}>
              <DialogContent className="desk draft-template-dialog sm:max-w-lg max-h-[85dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>使用私人模板</DialogTitle>
                  <DialogDescription>选择模板及训练日期</DialogDescription>
                </DialogHeader>
                <ErrorNotice error={templates.error ?? error} />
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
                        await api.POST(
                          "/api/v1/drafts/{draftId}/from-template",
                          {
                            params: {
                              path: { draftId: draft.id },
                              header: { "X-FitNourish-Request": "web" },
                            },
                            headers: {
                              "Idempotency-Key": templateCopyKey.keyFor(body),
                            },
                            body,
                          },
                        ),
                      );
                      adopt(updated);
                      templateCopyKey.resetKey();
                      setNotice("训练已从模板添加。");
                      setTemplateOpen(false);
                    } catch (reason) {
                      fail(reason);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  复制模板到此日期
                </Button>
                {dirty && (
                  <div className="flex items-center justify-between gap-2">
                    <p>请先保存当前更改</p>
                    <Jump
                      type="submit"
                      form="draft-meta"
                      variant="outline"
                      disabled={busy || isSubmitting}
                    >
                      保存草稿
                    </Jump>
                  </div>
                )}
              </DialogContent>
            </Dialog>
          )}
          {baseline.kind === "nutrition" && (
            <Dialog
              open={nutritionCopyOpen}
              onOpenChange={setNutritionCopyOpen}
            >
              <DialogContent className="desk nutrition-copy-dialog w-[min(460px,95vw)] sm:max-w-none">
                <DialogHeader>
                  <DialogTitle>复制这一天</DialogTitle>
                  <DialogDescription>
                    复制每日目标、餐次和食物到另一个日期
                  </DialogDescription>
                </DialogHeader>
                <ErrorNotice error={error} />
                <div className="nutrition-copy-fields">
                  <label htmlFor="nutrition-copy-source">复制来源日期</label>
                  <Select
                    value={copySource}
                    disabled={busy || isSubmitting}
                    onValueChange={setCopySource}
                  >
                    <SelectTrigger
                      id="nutrition-copy-source"
                      className="w-full"
                    >
                      <SelectValue placeholder="选择已保存的日期" />
                    </SelectTrigger>
                    <SelectContent>
                      {baseline.content?.days
                        ?.filter((day) => day.day)
                        .map((day) => (
                          <SelectItem key={day.id} value={day.day!}>
                            {day.day}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Input
                    id="nutrition-copy-target"
                    label="复制目标日期"
                    type="date"
                    value={copyTarget}
                    disabled={busy || isSubmitting}
                    onChange={(e) => setCopyTarget(e.target.value)}
                  />
                  <Button
                    disabled={
                      dirty ||
                      busy ||
                      isSubmitting ||
                      !copySource ||
                      !copyTarget ||
                      copySource === copyTarget ||
                      (baseline.kind === "nutrition" &&
                        Boolean(
                          baseline.content?.days?.some(
                            (day) => day.day === copyTarget,
                          ),
                        ))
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
                                "Idempotency-Key":
                                  nutritionCopyKey.keyFor(body),
                              },
                              body,
                            },
                          ),
                        );
                        adopt(updated);
                        nutritionCopyKey.resetKey();
                        setNotice("已复制到 " + copyTarget);
                        setNutritionCopyOpen(false);
                      } catch (reason) {
                        fail(reason);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    复制到此日期
                  </Button>
                  {baseline.kind === "nutrition" &&
                    baseline.content?.days?.some(
                      (day) => day.day === copyTarget,
                    ) && (
                      <p className="text-sm text-muted-foreground">
                        这个日期已有安排，请选择其他日期。
                      </p>
                    )}
                  {dirty && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-muted-foreground">
                        先保存当前更改
                      </span>
                      <Jump
                        type="submit"
                        form="draft-meta"
                        variant="outline"
                        disabled={busy || isSubmitting}
                      >
                        保存草稿
                      </Jump>
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}
          <Sheet open={deliveryOpen} onOpenChange={setDeliveryOpen}>
            <SheetContent
              className="desk draft-delivery-sheet flex h-dvh w-[min(680px,100vw)] flex-col gap-0 overflow-hidden p-0 sm:max-w-none"
              onOpenAutoFocus={restoreConflictFocus}
              onCloseAutoFocus={restoreConflictFocus}
            >
              <DeliveryPanel
                draft={baseline}
                studentName={profile.data?.basic.displayName || "学员"}
                preview={preview}
                error={error}
                updateExisting={updateExisting}
                onModeChange={(update) => {
                  setUpdateExisting(update);
                  if (!update) setReplaceVersionId("");
                  setPreview(undefined);
                }}
                replacement={replaceVersionId}
                onReplacementChange={(id) => {
                  setReplaceVersionId(id);
                  setPreview(undefined);
                }}
                versions={
                  versions.data?.pages
                    .flatMap((page) => page.items)
                    .filter(
                      (version) =>
                        version.kind === draft.kind &&
                        version.effectiveFrom &&
                        version.effectiveTo &&
                        version.effectiveTo >= businessToday(),
                    ) ?? []
                }
                versionsError={versions.error}
                loadingVersions={versions.isPending}
                moreVersions={Boolean(versions.hasNextPage)}
                fetchingVersions={versions.isFetchingNextPage}
                onMoreVersions={() => void versions.fetchNextPage()}
                risks={knownRisks}
                riskOpen={riskOpen}
                review={review}
                onReviewChange={(value) => {
                  setReview(value);
                  setPreview(undefined);
                }}
                dirty={dirty}
                stale={mismatch}
                disabled={busy || isSubmitting || mismatch}
                onFix={resolvePlanConflict}
                onPreview={previewDelivery}
                onDeliver={deliverPlan}
              />
            </SheetContent>
          </Sheet>
        </>
      )}
      <div id="save-plan" className="draft-editor-footer">
        <span className="text-muted-foreground" role="status">
          {locked
            ? "已交付"
            : isSubmitting
              ? "保存中…"
              : dirty
                ? "有未保存的更改"
                : notice || "已保存"}{" "}
          · 修订 {baseline.revision}
        </span>
        <div className="draft-footer-actions">
          {!locked && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Jump
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="草稿更多操作"
                  disabled={busy || isSubmitting}
                >
                  <MoreHorizontal aria-hidden="true" />
                </Jump>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start rounded-sm border-0 px-2 py-1.5 font-normal text-destructive shadow-none"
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
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start rounded-sm border-0 px-2 py-1.5 font-normal shadow-none"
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
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!locked && (
            <>
              <Jump
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || isSubmitting || mismatch}
                onClick={() => setAiOpen(true)}
              >
                <Sparkles aria-hidden="true" />
                AI 辅助
              </Jump>
              <Jump
                type="submit"
                form="draft-meta"
                variant="outline"
                disabled={busy || isSubmitting}
              >
                <Save aria-hidden="true" />
                保存草稿
              </Jump>
              <Jump
                type="button"
                disabled={busy || isSubmitting || mismatch}
                onClick={() => setDeliveryOpen(true)}
              >
                <Send aria-hidden="true" />
                交付计划
              </Jump>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
