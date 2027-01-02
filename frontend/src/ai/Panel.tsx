import { useState } from "react";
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
import { isDemoAccount } from "../business-time";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "../../preview/ui/dialog";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Search,
  Dumbbell,
  Utensils,
  Sparkles,
  LoaderCircle,
  X,
  CheckCheck,
  CalendarDays,
  Plus,
} from "lucide-react";
import { assetFor } from "../library/LibraryBrowse";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "../../preview/ui/table";
import type { Draft } from "../plans/types";
import type { PlanFix } from "../plans/PlanBlockers";

type Review = components["schemas"]["AIReviewView"];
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
  if (expanded) return <AIContent {...props} />;
  return (
    <details>
      <summary>AI 辅助起草</summary>
      <AIContent {...props} />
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
}: Props) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const reviewId = params.get("aiReviewId") ?? "";
  const [view, setView] = useState("setup");
  const [mode, setMode] = useState<"live" | "sample">("live");
  const [consent, setConsent] = useState<"" | "fictional" | "authorized">(
    isDemoAccount() ? "fictional" : "",
  );
  const [instruction, setInstruction] = useState(
    draft.origin?.instruction ?? "根据学员目标和现有安排，制定本周计划。",
  );
  const [riskReview, setRiskReview] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const references =
    draft.kind === "training" ? draft.exerciseReferences : draft.foodReferences;
  const [selected, setSelected] = useState<Record<string, Resource>>(() =>
    Object.fromEntries(references.map((item) => [item.versionId, item])),
  );
  const [initialized, setInitialized] = useState(references.length > 0);
  const [hydrated, setHydrated] = useState(false);
  const [edited, setEdited] = useState(false);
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
      const data =
        draft.kind === "training"
          ? checked(await api.GET("/api/v1/library/exercises", options))
          : checked(await api.GET("/api/v1/library/foods", options));
      return {
        items: data.items
          .filter(
            (item) =>
              !/虚构|仅用于软件演示/.test(
                item.name + ("instructions" in item ? item.instructions : ""),
              ),
          )
          .map((item) => ({
            versionId: item.versionId,
            name: item.name,
            description:
              "equipment" in item
                ? item.bodyPart + " · " + item.equipment
                : item.category,
          })),
        nextCursor: data.nextCursor,
      };
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const resourceList =
    catalogue.data?.pages.flatMap((page) => page.items) ?? [];
  if (!initialized && !reviewId && catalogue.data) {
    setInitialized(true);
    setSelected(
      Object.fromEntries(
        catalogue.data.pages[0].items
          .slice(0, 100)
          .map((item) => [item.versionId, item]),
      ),
    );
  }
  const denied = isAccessFailure(error) || isAccessFailure(query.error);
  const wrongDraft = Boolean(query.data && query.data.draftId !== draft.id);
  const result = !denied && !wrongDraft ? query.data : undefined;
  if (result && !hydrated && !edited) {
    setHydrated(true);
    setInitialized(true);
    setSelected(
      Object.fromEntries(
        approvedResources(result.payload).map((item) => [item.versionId, item]),
      ),
    );
    if (typeof result.payload.instruction === "string")
      setInstruction(result.payload.instruction);
    if (typeof result.payload.riskReview === "string")
      setRiskReview(result.payload.riskReview);
    if (result.mode) setMode(result.mode);
    if (result.dataConsent) setConsent(result.dataConsent);
  }
  const resultId = result?.id;
  const resultState = result?.state;
  const resultKey = resultId + ":" + resultState;
  const [previousResult, setPreviousResult] = useState<string>();
  if (previousResult !== resultKey) {
    setPreviousResult(resultKey);
    if (resultId && resultState !== "preview") setView("result");
    if (resultState === "ready") setError(undefined);
  }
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
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    setNotice("");
    try {
      await action();
    } catch (reason) {
      setError(reason);
      if (isAccessFailure(reason)) unavailable(reason);
    } finally {
      setBusy(false);
    }
  };
  const generate = () =>
    perform(async () => {
      const dataConsent = mode === "sample" ? "fictional" : consent;
      if (!dataConsent) return;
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
      if (!prepared.canGenerate || !prepared.previewId) {
        setNotice(
          prepared.conflicts.map((item) => item.message).join("；") ||
            "请选择可用的资源后生成。",
        );
        return;
      }
      const id = prepared.previewId;
      const next = new URLSearchParams(params);
      next.set("aiReviewId", id);
      setHydrated(true);
      setParams(next, { replace: true });
      setView("result");
      requestKey.resetKey();
      try {
        const review = checked(
          await api.POST("/api/v1/ai-previews/{previewId}/generate", {
            params: {
              path: { previewId: id },
              header: {
                "X-FitNourish-Request": "web",
                "Idempotency-Key": requestKey.keyFor({ id, mode, consent }),
              },
            },
            body: { mode, dataConsent },
          }),
        );
        cache.setQueryData(["ai-review", me.id, id], review);
        setView("result");
      } finally {
        void cache.invalidateQueries({ queryKey: ["ai-review", me.id, id] });
      }
    });
  const decide = () =>
    perform(async () => {
      if (!result) return;
      lockEditor(true);
      try {
        const review = checked(
          await api.POST("/api/v1/ai-reviews/{reviewId}/decision", {
            ...write,
            params: { ...write.params, path: { reviewId } },
            body: {
              decision: "accept",
              draftRevision: draft.revision,
              safetyConfirmed: true,
            },
          }),
        );
        // Refresh the draft before marking this result accepted locally, so a failed read can be retried.
        const updated = checked(
          await api.GET("/api/v1/drafts/{draftId}", {
            params: { path: { draftId: draft.id } },
          }),
        );
        adopt(updated);
        cache.setQueryData(queryKey, review);
        setNotice("已采纳到草稿，可继续编辑。");
      } finally {
        lockEditor(false);
      }
    });
  const pending = result?.state === "pending";
  const controlsDisabled =
    busy ||
    disabled ||
    pending ||
    denied ||
    wrongDraft ||
    Boolean(reviewId && query.isPending);
  const selectedList = Object.values(selected);
  const kindLabel = draft.kind === "training" ? "动作" : "食物";
  const toggle = (resource: Resource, include: boolean) => {
    setEdited(true);
    setInitialized(true);
    setSelected((current) => {
      const next = { ...current };
      if (include && Object.keys(next).length < 100)
        next[resource.versionId] = resource;
      else if (!include) delete next[resource.versionId];
      return next;
    });
  };
  const acceptReason = dirty
    ? "先保存编辑区的更改，再采纳计划"
    : result?.state === "ready" && draft.revision !== result.basedOnRevision
      ? "草稿已更新，请调整要求后重新生成"
      : result?.state === "ready" && result.conflicts.length
        ? result.conflicts[0].message
        : "";
  return (
    <Tabs.Root value={view} onValueChange={setView} className="ai-draft-panel">
      <Tabs.List className="ai-draft-tabs" aria-label="AI 起草">
        <Tabs.Trigger value="setup">起草要求</Tabs.Trigger>
        <Tabs.Trigger
          value="result"
          disabled={!busy && (!result || result.state === "preview")}
        >
          生成的计划
        </Tabs.Trigger>
      </Tabs.List>
      <div className="ai-draft-notices">
        <ErrorNotice error={error || query.error} />
        {notice && <p role="status">{notice}</p>}
        {wrongDraft && (
          <p role="alert">这条建议属于其他草稿，请从对应草稿打开。</p>
        )}
      </div>
      <Tabs.Content value="setup" className="ai-draft-tab-scroll">
        <div className="ai-brief">
          <div className="ai-draft-context">
            <CalendarDays size={15} />
            {draft.startsOn || "今天"} — {draft.endsOn || "未来一周"}
            <Badge variant="secondary">
              {draft.kind === "training" ? "训练计划" : "营养计划"}
            </Badge>
          </div>
          <div className="ai-field">
            <label htmlFor="ai-instruction">你想怎样安排？</label>
            <Textarea
              id="ai-instruction"
              className="min-h-36 resize-none text-base"
              maxLength={2000}
              value={instruction}
              disabled={controlsDisabled}
              onChange={(e) => {
                setEdited(true);
                setInstruction(e.target.value);
              }}
              placeholder="例如：每周练三次，每次45分钟，沿用现有动作，适当增加背部训练。"
            />
          </div>
          <section className="ai-selected-resources">
            <header>
              <strong>可使用的{kindLabel}</strong>
              <span>{selectedList.length} 项</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={controlsDisabled}
                onClick={() => setPickerOpen(true)}
              >
                <Plus />
                选择{kindLabel}
              </Button>
            </header>
            <div className="ai-selected-chips">
              {selectedList.map((item) => (
                <Badge key={item.versionId} variant="secondary">
                  {item.name}
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => toggle(item, false)}
                    aria-label={"移除" + item.name}
                  >
                    <X size={13} />
                  </button>
                </Badge>
              ))}
            </div>
            {!selectedList.length && <p>选择{kindLabel}后即可生成。</p>}
          </section>
          <details className="ai-more-settings">
            <summary>更多设置</summary>
            <div className="ai-field">
              <label htmlFor="ai-risk">补充说明（选填）</label>
              <Textarea
                id="ai-risk"
                value={riskReview}
                maxLength={2000}
                disabled={controlsDisabled}
                onChange={(e) => {
                  setEdited(true);
                  setRiskReview(e.target.value);
                }}
                placeholder="有需要特别考虑的情况，可以写在这里。"
              />
            </div>
            <div className="ai-field">
              <label htmlFor="ai-mode">生成方式</label>
              <Select
                value={mode}
                onValueChange={(value) => setMode(value as "live" | "sample")}
                disabled={controlsDisabled}
              >
                <SelectTrigger id="ai-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="live">DeepSeek</SelectItem>
                  <SelectItem value="sample">演示样例</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </details>
          {!isDemoAccount() && mode === "live" && (
            <div className="ai-field">
              <label htmlFor="ai-consent">本次发送的资料</label>
              <Select
                value={consent}
                onValueChange={(value) =>
                  setConsent(value as "fictional" | "authorized")
                }
                disabled={controlsDisabled}
              >
                <SelectTrigger id="ai-consent">
                  <SelectValue placeholder="选择资料范围" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fictional">模拟资料</SelectItem>
                  <SelectItem value="authorized">已获授权的学员资料</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </Tabs.Content>
      <Tabs.Content value="result" className="ai-draft-tab-scroll">
        {busy || pending || query.isPending ? (
          <div className="ai-pending" role="status">
            <LoaderCircle className="animate-spin" />
            <strong>正在生成计划</strong>
            <span>完成后会显示在这里</span>
          </div>
        ) : result?.proposal ? (
          <div className="ai-review-result">
            <header>
              <h3>
                <Sparkles size={18} />
                {result.state === "accepted" ? "已采纳的计划" : "生成的计划"}
              </h3>
              <Badge variant="secondary">
                {result.mode === "sample" ? "演示样例" : "DeepSeek"}
              </Badge>
            </header>
            {result.mode !== "sample" && (
              <p className="ai-proposal-summary">{result.proposal.summary}</p>
            )}
            <PlanSummary value={result.proposal} names={names} />
            {(result.proposal.unresolvedIssues ?? []).length > 0 && (
              <details className="ai-more-settings">
                <summary>
                  补充建议 · {result.proposal.unresolvedIssues?.length} 项
                </summary>
                <ul>
                  {result.proposal.unresolvedIssues?.map((issue, index) => (
                    <li key={index}>{issue}</li>
                  ))}
                </ul>
              </details>
            )}
            <details className="ai-more-settings">
              <summary>查看原草稿</summary>
              <PlanSummary value={draft} names={names} />
            </details>
          </div>
        ) : result?.state === "failed" ? (
          <div className="ai-pending">
            <p>{result.problem?.message || "这次生成未完成，请重试。"}</p>
            <Button variant="outline" onClick={() => setView("setup")}>
              返回起草要求
            </Button>
          </div>
        ) : (
          <div className="ai-pending">
            <p>暂时没有生成结果</p>
            <Button
              variant="outline"
              onClick={() =>
                query.isError ? void query.refetch() : setView("setup")
              }
            >
              {query.isError ? "重新载入" : "返回起草要求"}
            </Button>
          </div>
        )}
      </Tabs.Content>
      <footer className="ai-draft-footer">
        <span role="status">
          {dirty
            ? "先保存编辑区的更改"
            : pending || busy
              ? "正在处理…"
              : view === "setup"
                ? mode === "sample"
                  ? "演示样例"
                  : "DeepSeek"
                : acceptReason ||
                  (result?.state === "accepted"
                    ? "已更新草稿"
                    : "采纳后可继续编辑")}
        </span>
        <div>
          {view === "setup" ? (
            <Button
              type="button"
              disabled={
                controlsDisabled ||
                dirty ||
                !instruction.trim() ||
                !selectedList.length ||
                (mode === "live" && !consent)
              }
              onClick={() => void generate()}
            >
              <Sparkles />
              {busy ? "正在生成…" : "生成计划"}
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={controlsDisabled}
                onClick={() => setView("setup")}
              >
                调整要求
              </Button>
              {(result?.state === "ready" || result?.state === "accepted") && (
                <Button
                  type="button"
                  disabled={
                    controlsDisabled ||
                    dirty ||
                    Boolean(acceptReason) ||
                    result.state === "accepted"
                  }
                  onClick={() => void decide()}
                >
                  <CheckCheck />
                  {result.state === "accepted" ? "已采纳" : "采纳到草稿"}
                </Button>
              )}
            </>
          )}
        </div>
      </footer>
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="desk ai-resource-dialog flex h-[min(640px,85dvh)] w-[min(640px,95vw)] max-w-none flex-col gap-3 p-5 sm:max-w-none">
          <DialogHeader>
            <DialogTitle>选择{kindLabel}</DialogTitle>
            <DialogDescription>已选 {selectedList.length} 项</DialogDescription>
          </DialogHeader>
          <form
            className="ai-resource-search"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchInput.trim());
            }}
          >
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={"搜索" + kindLabel}
              aria-label={"搜索" + kindLabel}
            />
            <Button type="submit" variant="outline" aria-label="搜索">
              <Search />
            </Button>
          </form>
          <ScrollArea className="min-h-0 flex-1">
            <div className="ai-resource-list">
              <ErrorNotice error={catalogue.error} />
              {catalogue.isPending && <p>正在载入…</p>}
              {!catalogue.isPending && !resourceList.length && (
                <p>没有匹配的{kindLabel}</p>
              )}
              {resourceList.map((item) => {
                const image = assetFor(item.name);
                return (
                  <label
                    key={item.versionId}
                    className="ai-resource-option"
                    data-selected={selected[item.versionId] ? "" : undefined}
                  >
                    <Checkbox
                      checked={Boolean(selected[item.versionId])}
                      disabled={
                        controlsDisabled ||
                        (!selected[item.versionId] &&
                          selectedList.length >= 100)
                      }
                      onCheckedChange={(value) => toggle(item, value === true)}
                    />
                    <span className="ai-resource-thumb">
                      {image ? (
                        <img src={image.images[0]} alt="" />
                      ) : draft.kind === "training" ? (
                        <Dumbbell />
                      ) : (
                        <Utensils />
                      )}
                    </span>
                    <span className="ai-resource-caption">
                      <strong>{item.name}</strong>
                      <small>{item.description}</small>
                    </span>
                  </label>
                );
              })}
              {catalogue.hasNextPage && (
                <Button
                  variant="ghost"
                  disabled={catalogue.isFetchingNextPage}
                  onClick={() => void catalogue.fetchNextPage()}
                >
                  载入更多
                </Button>
              )}
            </div>
          </ScrollArea>
          <DialogFooter>
            <Button type="button" onClick={() => setPickerOpen(false)}>
              完成选择
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Tabs.Root>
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
