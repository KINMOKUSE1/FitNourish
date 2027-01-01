import { useEffect, useRef, useState } from "react";
import { Tabs } from "radix-ui";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLoaderData, useSearchParams } from "react-router";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Textarea } from "../../preview/ui/textarea";
import { Checkbox } from "../../preview/ui/checkbox";
import { Badge } from "../../preview/ui/badge";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Search,
  Dumbbell,
  Utensils,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  LoaderCircle,
  X,
  CheckCheck,
  ShieldCheck,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import { assetFor } from "../library/LibraryBrowse";
import { states } from "../library/types";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "../../preview/ui/table";
import type { Draft } from "../plans/types";
import { PlanBlockers, type PlanFix } from "../plans/PlanBlockers";

type Review = components["schemas"]["AIReviewView"];
type Preview = components["schemas"]["AIInputPreview"];
type Resource = { versionId: string; name: string; description?: string };
type Props = {
  draft: Draft;
  dirty: boolean;
  disabled: boolean;
  replaceVersionId?: string;
  adopt: (draft: Draft) => void;
  lockEditor: (locked: boolean) => void;
  unavailable: (reason: unknown) => void;
  onResolveConflict?: (target: PlanFix) => void;
};

export function AIPanel({
  expanded = false,
  ...props
}: Props & { expanded?: boolean }) {
  const [params] = useSearchParams();
  const [open, setOpen] = useState(
    expanded || Boolean(params.get("aiReviewId")),
  );
  if (expanded) return <AIContent {...props} />;
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>AI 辅助起草与修改</summary>
      {open && <AIContent {...props} />}
    </details>
  );
}

function AIContent({
  draft,
  dirty,
  disabled,
  replaceVersionId,
  adopt,
  lockEditor,
  unavailable,
  onResolveConflict,
}: Props) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const reviewId = params.get("aiReviewId") ?? "";
  const [mode, setMode] = useState<"" | "live" | "sample">("");
  const [view, setView] = useState("setup");
  const [consent, setConsent] = useState<"" | "fictional" | "authorized">("");
  const [inputChecked, setInputChecked] = useState(false);
  const [inputEdited, setInputEdited] = useState(false);
  const [safety, setSafety] = useState(false);
  const [instruction, setInstruction] = useState(
    draft.origin?.instruction ??
      "根据已保存资料与日期起草；有修改要求时保留其他内容。",
  );
  const [riskReview, setRiskReview] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Record<string, Resource>>({});
  const [preview, setPreview] = useState<Preview>();
  const hydrated = useRef(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const requestKey = useRequestKey();
  const queryKey = ["ai-review", me.id, reviewId];
  const query = useQuery({
    queryKey,
    enabled: Boolean(reviewId),
    retry: false,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/ai-reviews/{reviewId}", {
          signal,
          params: { path: { reviewId } },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.state === "pending" ? 2000 : false,
    refetchIntervalInBackground: false,
  });
  useRefreshOnFocus(query.refetch, Boolean(reviewId));
  const catalogue = useInfiniteQuery({
    queryKey: ["ai-resources", me.id, draft.kind, search],
    initialPageParam: null as string | null,
    queryFn: async ({
      pageParam,
      signal,
    }): Promise<{ items: Resource[]; nextCursor: string | null }> => {
      const options = {
        signal,
        params: { query: { search, cursor: pageParam ?? undefined } },
      };
      const result =
        draft.kind === "training"
          ? checked(await api.GET("/api/v1/library/exercises", options))
          : checked(await api.GET("/api/v1/library/foods", options));
      return {
        items: result.items.map((item) => ({
          versionId: item.versionId,
          name: item.name,
          description:
            "equipment" in item
              ? item.bodyPart + " · " + item.equipment
              : item.category + " · " + states[item.state],
        })),
        nextCursor: result.nextCursor,
      };
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const denied = isAccessFailure(error) || isAccessFailure(query.error);
  const wrongDraft = Boolean(query.data && query.data.draftId !== draft.id);
  const result = !denied && !wrongDraft ? query.data : undefined;
  useEffect(() => {
    if (!result || hydrated.current || inputEdited) return;
    hydrated.current = true;
    const resources = approvedResources(result.payload);
    setSelected(
      Object.fromEntries(
        resources.map((resource) => [resource.versionId, resource]),
      ),
    );
    if (typeof result.payload.instruction === "string")
      setInstruction(result.payload.instruction);
    if (typeof result.payload.riskReview === "string")
      setRiskReview(result.payload.riskReview);
  }, [result, inputEdited]);
  const resultId = result?.id;
  const resultState = result?.state;
  useEffect(() => {
    if (resultId) setView(resultState === "preview" ? "input" : "review");
  }, [resultId, resultState]);
  const payload =
    denied || wrongDraft ? undefined : (preview?.payload ?? result?.payload);
  const inputReady =
    (preview?.canGenerate ?? result?.state === "preview") &&
    result?.state === "preview" &&
    !inputEdited;
  const conflictList = preview?.conflicts ?? [];
  const references =
    draft.kind === "training" ? draft.exerciseReferences : draft.foodReferences;
  const names = Object.fromEntries(
    [
      ...references,
      ...approvedResources(result?.payload),
      ...Object.values(selected),
    ].map((item) => [item.versionId, item.name]),
  );
  const write = {
    params: { header: { "X-FitNourish-Request": "web" as const } },
  };
  const fail = (reason: unknown) => {
    setError(reason);
    if (isAccessFailure(reason)) unavailable(reason);
  };
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    setNotice("");
    try {
      await action();
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(false);
    }
  };
  const prepare = () =>
    perform(async () => {
      const prepared = checked(
        await api.POST("/api/v1/drafts/{draftId}/ai-previews", {
          ...write,
          params: { ...write.params, path: { draftId: draft.id } },
          body: {
            draftRevision: draft.revision,
            resourceVersionIds: Object.keys(selected),
            instruction,
            riskReview,
            replaceVersionId: replaceVersionId || null,
          },
        }),
      );
      setPreview(prepared);
      setInputEdited(false);
      setSafety(false);
      setInputChecked(false);
      setConsent("");
      setMode("");
      setView("input");
      requestKey.resetKey();
      const next = new URLSearchParams(params);
      if (prepared.previewId) next.set("aiReviewId", prepared.previewId);
      else next.delete("aiReviewId");
      setParams(next, { replace: true });
    });
  const generate = () =>
    perform(async () => {
      if (!reviewId || !consent || !mode) return;
      const review = checked(
        await api.POST("/api/v1/ai-previews/{previewId}/generate", {
          params: {
            path: { previewId: reviewId },
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": requestKey.keyFor({ reviewId, mode, consent }),
            },
          },
          body: { mode, dataConsent: consent },
        }),
      );
      cache.setQueryData(queryKey, review);
      setPreview(undefined);
      setView("review");
    });
  const decide = (decision: "accept" | "reject") =>
    perform(async () => {
      if (!result) return;
      if (decision === "accept") lockEditor(true);
      try {
        const review = checked(
          await api.POST("/api/v1/ai-reviews/{reviewId}/decision", {
            ...write,
            params: { ...write.params, path: { reviewId } },
            body: {
              decision,
              draftRevision: result.basedOnRevision,
              safetyConfirmed: safety,
            },
          }),
        );
        cache.setQueryData(queryKey, review);
        if (decision === "accept") {
          const updated = checked(
            await api.GET("/api/v1/drafts/{draftId}", {
              params: { path: { draftId: draft.id } },
            }),
          );
          adopt(updated);
          setNotice("AI 建议已采纳为草稿，尚未交付。");
        } else setNotice("已拒绝建议，原草稿保持不变。");
      } finally {
        if (decision === "accept") lockEditor(false);
      }
    });
  const resourceList =
    catalogue.data?.pages.flatMap((page) => page.items) ?? [];
  const selectedList = Object.values(selected);
  const pending = result?.state === "pending";
  const controlsDisabled = busy || disabled || pending || denied || wrongDraft;
  const selectionCount = selectedList.length;
  function invalidateInput() {
    setInputEdited(true);
    setInputChecked(false);
    setSafety(false);
  }
  function toggleResource(resource: Resource, checked: boolean) {
    invalidateInput();
    setSelected((current) => {
      const next = { ...current };
      if (checked && Object.keys(next).length < 100)
        next[resource.versionId] = resource;
      else if (!checked) delete next[resource.versionId];
      return next;
    });
  }
  const configured = preview?.configured;
  const resources = payload ? approvedResources(payload) : [];
  const acceptBlockers = result
    ? [
        ...result.conflicts,
        ...(result.proposal?.unresolvedIssues ?? [])
          .filter(
            (issue) =>
              !result.conflicts.some((conflict) => conflict.message === issue),
          )
          .map((issue) => ({
            code: "AI_UNRESOLVED_LIMITATION",
            message: issue,
          })),
      ].filter(
        (item, index, all) =>
          all.findIndex(
            (other) =>
              other.code === item.code && other.message === item.message,
          ) === index,
      )
    : [];
  function showAcceptBlockers() {
    document
      .getElementById("ai-accept-blockers")
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  const acceptReason = busy
    ? "正在处理…"
    : disabled
      ? "草稿状态已变化，请返回编辑区核对"
      : dirty
        ? "先保存草稿中的更改，再重新生成建议"
        : acceptBlockers.length
          ? acceptBlockers.length + " 项问题待处理"
          : draft.revision !== result?.basedOnRevision
            ? "草稿修订已更新，请重新生成建议"
            : !safety
              ? "勾选审核确认后可采纳"
              : "";
  const canGenerate =
    !controlsDisabled &&
    !dirty &&
    inputReady &&
    consent !== "" &&
    mode !== "" &&
    inputChecked &&
    draft.revision === result?.basedOnRevision &&
    configured !== undefined &&
    !(mode === "live" && configured === false);
  return (
    <Tabs.Root className="ai-draft-panel" value={view} onValueChange={setView}>
      <Tabs.List aria-label="AI 起草步骤" className="ai-draft-tabs">
        <Tabs.Trigger value="setup">
          <span>01</span>起草设置
        </Tabs.Trigger>
        <Tabs.Trigger value="input" disabled={!payload && !preview}>
          <span>02</span>预览与授权
        </Tabs.Trigger>
        <Tabs.Trigger
          value="review"
          disabled={!result || result.state === "preview"}
        >
          <span>03</span>审核建议
        </Tabs.Trigger>
      </Tabs.List>
      <div className="ai-draft-notices">
        <ErrorNotice error={error ?? query.error} />
        {wrongDraft && <p role="alert">这条建议不属于当前草稿，请重新预览。</p>}
        {notice && <p role="status">{notice}</p>}
        {dirty && (
          <p role="status">草稿有未保存的更改，请返回编辑区保存后继续。</p>
        )}
        {query.error && !isAccessFailure(query.error) && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || query.isFetching}
            onClick={() => void query.refetch()}
          >
            重试读取建议
          </Button>
        )}
      </div>
      <Tabs.Content value="setup" className="ai-draft-setup">
        <aside className="ai-resource-pane">
          <header>
            <strong>
              {draft.kind === "training" ? (
                <Dumbbell size={16} aria-hidden="true" />
              ) : (
                <Utensils size={16} aria-hidden="true" />
              )}
              {draft.kind === "training" ? "可用动作" : "可用食物"}
            </strong>
            <Badge variant="secondary">已选 {selectionCount}/100</Badge>
          </header>
          <form
            className="ai-resource-search"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(searchInput.trim());
            }}
          >
            <Input
              aria-label="搜索可用资源"
              placeholder={
                draft.kind === "training" ? "搜索动作…" : "搜索食物…"
              }
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <Button
              type="submit"
              size="icon"
              variant="outline"
              aria-label="搜索可用资源"
            >
              <Search aria-hidden="true" />
            </Button>
          </form>
          <ScrollArea className="min-h-0 flex-1">
            <div className="ai-resource-list">
              <ErrorNotice error={catalogue.error} />
              {catalogue.isPending && <p role="status">正在载入资源…</p>}
              {!catalogue.isPending &&
                !resourceList.length &&
                !catalogue.error && <p>没有匹配的资源</p>}
              {resourceList.map((resource) => {
                const asset = assetFor(resource.name);
                const checked = Boolean(selected[resource.versionId]);
                return (
                  <label
                    className="ai-resource-option"
                    data-selected={checked || undefined}
                    key={resource.versionId}
                  >
                    <span className="ai-resource-thumb">
                      {asset ? (
                        <img src={asset.images[0]} alt="" loading="lazy" />
                      ) : draft.kind === "training" ? (
                        <Dumbbell size={22} aria-hidden="true" />
                      ) : (
                        <Utensils size={22} aria-hidden="true" />
                      )}
                    </span>
                    <span className="ai-resource-caption">
                      <strong title={resource.name}>{resource.name}</strong>
                      <small>{resource.description}</small>
                    </span>
                    <Checkbox
                      checked={checked}
                      aria-label={"允许使用" + resource.name}
                      disabled={
                        controlsDisabled || (!checked && selectionCount >= 100)
                      }
                      onCheckedChange={(value) =>
                        toggleResource(resource, value === true)
                      }
                    />
                  </label>
                );
              })}
              {catalogue.hasNextPage && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={catalogue.isFetchingNextPage}
                  onClick={() => void catalogue.fetchNextPage()}
                >
                  {catalogue.isFetchingNextPage ? "正在载入…" : "更多资源"}
                </Button>
              )}
            </div>
          </ScrollArea>
        </aside>
        <ScrollArea className="ai-brief-scroll min-h-0">
          <fieldset className="ai-brief" disabled={controlsDisabled}>
            <div className="ai-draft-context">
              <CalendarDays size={16} aria-hidden="true" />
              <span>
                {draft.startsOn ?? "未设开始日期"} —{" "}
                {draft.endsOn ?? "未设结束日期"}
              </span>
              <Badge variant="outline">修订 {draft.revision}</Badge>
            </div>
            <div className="ai-field">
              <label htmlFor="ai-instruction">起草要求</label>
              <Textarea
                id="ai-instruction"
                maxLength={2000}
                rows={5}
                value={instruction}
                onChange={(event) => {
                  setInstruction(event.target.value);
                  invalidateInput();
                }}
                placeholder="例如：每周安排三次训练，重点提升核心稳定性"
                className="min-h-32 resize-y"
              />
            </div>
            <div className="ai-selected-resources">
              <header>
                <strong>
                  已选{draft.kind === "training" ? "动作" : "食物"}
                </strong>
                <span>{selectionCount}</span>
              </header>
              {selectionCount ? (
                <div className="ai-selected-chips">
                  {selectedList.map((resource) => (
                    <Badge
                      variant="secondary"
                      className="max-w-full gap-1 py-1"
                      key={resource.versionId}
                    >
                      <span className="max-w-48 truncate" title={resource.name}>
                        {resource.name}
                      </span>
                      <button
                        type="button"
                        className="rounded-sm p-0.5 focus-visible:outline-2"
                        aria-label={"移除" + resource.name}
                        onClick={() => toggleResource(resource, false)}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : (
                <p>从左侧选择本次起草可用的资源</p>
              )}
            </div>
            <details className="ai-risk-details">
              <summary>
                <ShieldCheck size={15} aria-hidden="true" />
                限制与过敏处理说明
                <ChevronDown
                  className="ai-disclosure-arrow"
                  size={14}
                  aria-hidden="true"
                />
              </summary>
              <div className="ai-field">
                <label htmlFor="ai-risk-review">有已知限制时填写处理方式</label>
                <Textarea
                  id="ai-risk-review"
                  maxLength={2000}
                  rows={3}
                  value={riskReview}
                  onChange={(event) => {
                    setRiskReview(event.target.value);
                    invalidateInput();
                  }}
                  placeholder="例如：右肩不适，已核对本次可用动作"
                />
              </div>
            </details>
          </fieldset>
        </ScrollArea>
      </Tabs.Content>
      <Tabs.Content value="input" className="ai-draft-tab-scroll">
        <div className="ai-input-preview">
          {conflictList.map((item, index) => (
            <p role="alert" key={item.code + index}>
              {item.message}
              {item.fields &&
                "：" + Object.values(item.fields).flat().join("、")}
            </p>
          ))}
          {payload && (
            <>
              <header>
                <h3>
                  <CheckCheck size={17} aria-hidden="true" />
                  核对本次起草资料
                </h3>
                <Badge variant="outline">{resources.length} 项资源</Badge>
              </header>
              {inputEdited && (
                <p role="status">设置已改变，请返回起草设置重新预览。</p>
              )}
              <dl className="ai-input-summary">
                <div>
                  <dt>计划</dt>
                  <dd>
                    {draft.kind === "training" ? "训练" : "营养"} · 修订{" "}
                    {result?.basedOnRevision ?? draft.revision}
                  </dd>
                </div>
                <div>
                  <dt>日期</dt>
                  <dd>
                    {String(
                      (payload.dates as Record<string, unknown> | undefined)
                        ?.start ?? "—",
                    )}{" "}
                    —{" "}
                    {String(
                      (payload.dates as Record<string, unknown> | undefined)
                        ?.end ?? "—",
                    )}
                  </dd>
                </div>
                <div>
                  <dt>资源</dt>
                  <dd>
                    {resources.map((resource) => resource.name).join("、") ||
                      "—"}
                  </dd>
                </div>
                <div>
                  <dt>要求</dt>
                  <dd>{String(payload.instruction ?? "—")}</dd>
                </div>
              </dl>
              <details className="ai-raw-input">
                <summary>查看完整发送资料</summary>
                <JSONDetails value={payload} />
              </details>
              {configured === undefined && (
                <p role="status">重新预览资料后可选择本次生成方式。</p>
              )}
              <div className="ai-generation-options">
                <div className="ai-field">
                  <label htmlFor="ai-mode">生成方式</label>
                  <Select
                    value={mode}
                    disabled={controlsDisabled || result?.state !== "preview"}
                    onValueChange={(value) => {
                      setMode(value as "live" | "sample");
                      setInputChecked(false);
                    }}
                  >
                    <SelectTrigger id="ai-mode" className="w-full">
                      <SelectValue placeholder="选择生成方式" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="live" disabled={configured !== true}>
                        DeepSeek{configured === false ? "（未配置）" : ""}
                      </SelectItem>
                      <SelectItem value="sample">
                        演示样例（非模型生成）
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="ai-field">
                  <label htmlFor="ai-consent">资料范围</label>
                  <Select
                    value={consent}
                    disabled={controlsDisabled || result?.state !== "preview"}
                    onValueChange={(value) => {
                      setConsent(value as "fictional" | "authorized");
                      setInputChecked(false);
                    }}
                  >
                    <SelectTrigger id="ai-consent" className="w-full">
                      <SelectValue placeholder="选择授权范围" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fictional">仅虚构演示资料</SelectItem>
                      <SelectItem value="authorized">已取得学员授权</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <label className="ai-confirm" htmlFor="ai-input-checked">
                <Checkbox
                  id="ai-input-checked"
                  checked={inputChecked}
                  disabled={
                    controlsDisabled ||
                    result?.state !== "preview" ||
                    inputEdited
                  }
                  onCheckedChange={(value) => setInputChecked(value === true)}
                />
                已核对本次发送资料及授权范围
              </label>
            </>
          )}
        </div>
      </Tabs.Content>
      <Tabs.Content value="review" className="ai-draft-tab-scroll">
        {result && (
          <section className="ai-review-result" aria-label="AI 审核结果">
            <header>
              <h3>
                <Sparkles size={17} aria-hidden="true" />
                {
                  (
                    {
                      preview: "待生成",
                      pending: "正在生成",
                      ready: "待审核建议",
                      failed: "生成失败",
                      accepted: "已采纳",
                      rejected: "已拒绝",
                    } as const
                  )[result.state]
                }
              </h3>
              {result.mode && (
                <Badge variant="secondary">
                  {result.mode === "sample" ? "演示样例" : "DeepSeek"}
                </Badge>
              )}
            </header>
            {result.state === "pending" && (
              <div className="ai-pending">
                <LoaderCircle
                  className="animate-spin"
                  size={24}
                  aria-hidden="true"
                />
                <p role="status">正在生成建议，完成后自动显示</p>
              </div>
            )}
            {result.state === "failed" && (
              <p role="alert">
                {result.problem?.message ?? "生成失败，请重新预览后重试。"}
              </p>
            )}
            {result.state === "accepted" && (
              <p role="status">已采纳到草稿，尚未交付。</p>
            )}
            {result.state === "rejected" && (
              <p role="status">已拒绝这条建议。</p>
            )}
            {result.state === "ready" && (
              <div id="ai-accept-blockers">
                <PlanBlockers
                  conflicts={acceptBlockers}
                  kind={draft.kind}
                  action="采纳"
                  onFix={onResolveConflict}
                  onRestart={() => setView("setup")}
                  disabled={busy || disabled}
                />
              </div>
            )}
            {result.proposal && (
              <>
                {result.mode !== "sample" && (
                  <p className="ai-proposal-summary">
                    {result.proposal.summary}
                  </p>
                )}
                <div className="ai-comparison">
                  <section aria-label="已载入草稿内容">
                    <h4>当前草稿 · 修订 {draft.revision}</h4>
                    <PlanSummary value={draft} names={names} />
                  </section>
                  <section aria-label="AI建议内容">
                    <h4>{result.mode === "sample" ? "样例方案" : "AI 建议"}</h4>
                    <PlanSummary value={result.proposal} names={names} />
                  </section>
                </div>
              </>
            )}
            {result.usage && (
              <details className="ai-raw-input">
                <summary>生成详情</summary>
                <p>
                  {result.model ?? "—"} ·{" "}
                  {String(result.usage.totalTokens ?? "未知")} tokens
                </p>
              </details>
            )}
          </section>
        )}
      </Tabs.Content>
      <footer className="ai-draft-footer">
        {view === "review" && result?.state === "ready" ? (
          <div className="ai-accept-state" id="ai-accept-state" role="status">
            {acceptBlockers.length > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={showAcceptBlockers}
                className="h-auto justify-start p-0 text-[#95472e]"
              >
                {acceptBlockers.length} 项问题待处理 · 查看原因
              </Button>
            ) : (
              !dirty &&
              !disabled &&
              draft.revision === result.basedOnRevision && (
                <label className="ai-confirm" htmlFor="ai-safety">
                  <Checkbox
                    id="ai-safety"
                    checked={safety}
                    disabled={busy}
                    onCheckedChange={(value) => setSafety(value === true)}
                  />
                  已审核日期、计量和动作内容
                </label>
              )
            )}
            {acceptReason && !acceptBlockers.length && (
              <span>{acceptReason}</span>
            )}
          </div>
        ) : (
          <span>
            {busy
              ? "处理中…"
              : view === "setup"
                ? "已选 " + selectionCount + " 项资源"
                : view === "input"
                  ? "本次资料授权"
                  : ""}
          </span>
        )}
        <div>
          {view === "setup" && (
            <Button
              type="button"
              disabled={
                controlsDisabled ||
                dirty ||
                !instruction.trim() ||
                selectionCount === 0 ||
                selectionCount > 100
              }
              onClick={() => void prepare()}
            >
              预览资料
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
          {view === "input" && (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => setView("setup")}
              >
                <ArrowLeft aria-hidden="true" />
                返回设置
              </Button>
              <Button
                type="button"
                disabled={!canGenerate}
                onClick={() => void generate()}
              >
                <Sparkles aria-hidden="true" />
                生成待审建议
              </Button>
            </>
          )}
          {view === "review" && result?.state === "ready" && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={busy || disabled}
                onClick={() => void decide("reject")}
              >
                拒绝建议
              </Button>
              <Button
                type="button"
                disabled={
                  busy ||
                  disabled ||
                  dirty ||
                  !safety ||
                  acceptBlockers.length > 0 ||
                  draft.revision !== result.basedOnRevision
                }
                aria-describedby="ai-accept-state"
                onClick={() => void decide("accept")}
              >
                采纳到草稿
                <CheckCheck aria-hidden="true" />
              </Button>
            </>
          )}
          {view === "review" && result?.state === "failed" && (
            <Button
              type="button"
              variant="outline"
              disabled={controlsDisabled}
              onClick={() => setView("setup")}
            >
              返回设置重试
            </Button>
          )}
        </div>
      </footer>
    </Tabs.Root>
  );
}

function JSONDetails({ value }: { value: unknown }) {
  return (
    <pre
      style={{
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        maxWidth: "100%",
      }}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}
function PlanSummary({
  value,
  names,
}: {
  value: Draft | NonNullable<Review["proposal"]>;
  names: Record<string, string>;
}) {
  const sessions =
    value.kind === "training" ? (value.content?.sessions ?? []) : [];
  const days = value.kind === "nutrition" ? (value.content?.days ?? []) : [];
  return (
    <div className="ai-plan-summary">
      <p className="ai-plan-dates">
        <CalendarDays size={14} aria-hidden="true" />
        {value.startsOn ?? "未设置"} — {value.endsOn ?? "未设置"}
      </p>
      {value.kind === "training" ? (
        sessions.length ? (
          sessions.map((session, index) => (
            <details
              key={session.id ?? index}
              open={index === 0}
              className="ai-session-summary"
            >
              <summary>
                <span>
                  <strong>{session.title || "未命名训练"}</strong>
                  <small>{session.day ?? "未设日期"}</small>
                </span>
                <Badge variant="secondary">
                  {session.exercises?.length ?? 0} 动作
                </Badge>
              </summary>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>动作 / 组</TableHead>
                    <TableHead className="text-right">目标</TableHead>
                    <TableHead className="text-right">休息</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(session.exercises ?? []).map((exercise, exerciseIndex) =>
                    exercise.sets?.length ? (
                      exercise.sets.map((target, setIndex) => (
                        <TableRow
                          key={(exercise.id ?? exerciseIndex) + ":" + setIndex}
                        >
                          <TableCell>
                            <span className="ai-summary-exercise">
                              {names[exercise.exerciseVersionId ?? ""] ??
                                `未核实动作 ${exerciseIndex + 1}`}
                            </span>
                            <small>第 {setIndex + 1} 组</small>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {target.kg != null ? target.kg + " kg × " : ""}
                            {target.reps != null
                              ? target.reps + " 次"
                              : target.seconds != null
                                ? target.seconds + " 秒"
                                : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {target.restSeconds} 秒
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow key={exercise.id ?? exerciseIndex}>
                        <TableCell>
                          {names[exercise.exerciseVersionId ?? ""] ??
                            `未核实动作 ${exerciseIndex + 1}`}
                        </TableCell>
                        <TableCell colSpan={2}>尚无组次目标</TableCell>
                      </TableRow>
                    ),
                  )}
                </TableBody>
              </Table>
            </details>
          ))
        ) : (
          <p className="ai-summary-empty">尚未安排训练</p>
        )
      ) : days.length ? (
        days.map((day, index) => (
          <details
            key={day.id ?? index}
            open={index === 0}
            className="ai-session-summary"
          >
            <summary>
              <strong>{day.day ?? "未设日期"}</strong>
              <Badge variant="secondary">{day.meals?.length ?? 0} 餐</Badge>
            </summary>
            <dl className="ai-target-summary">
              {(
                [
                  ["energyKcal", "能量", "kcal"],
                  ["proteinG", "蛋白质", "g"],
                  ["fatG", "脂肪", "g"],
                  ["carbohydrateG", "碳水", "g"],
                ] as const
              ).map(([key, label, unit]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {day.targets?.[key] ?? "—"}
                    {day.targets?.[key] == null ? "" : " " + unit}
                  </dd>
                </div>
              ))}
            </dl>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>餐次 / 食物</TableHead>
                  <TableHead className="text-right">份量</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(day.meals ?? []).map((meal, mealIndex) =>
                  meal.items?.length ? (
                    meal.items.map((item, itemIndex) => (
                      <TableRow key={(meal.id ?? mealIndex) + ":" + itemIndex}>
                        <TableCell>
                          <span className="ai-summary-exercise">
                            {names[item.foodVersionId ?? ""] ?? "未核实食物"}
                          </span>
                          <small>{meal.name}</small>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.grams ?? "—"}
                          {item.grams == null ? "" : " g"}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow key={meal.id ?? mealIndex}>
                      <TableCell>{meal.name}</TableCell>
                      <TableCell>未添加食物</TableCell>
                    </TableRow>
                  ),
                )}
              </TableBody>
            </Table>
          </details>
        ))
      ) : (
        <p className="ai-summary-empty">尚未安排营养日</p>
      )}
    </div>
  );
}

function approvedResources(
  payload: Record<string, unknown> | undefined,
): Resource[] {
  if (!payload || !Array.isArray(payload.resources)) return [];
  return payload.resources.filter(
    (item): item is Resource =>
      typeof item === "object" &&
      item !== null &&
      typeof item.versionId === "string" &&
      typeof item.name === "string",
  );
}
