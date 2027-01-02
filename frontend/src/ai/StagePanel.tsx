import { useRef, useState } from "react";
import { Tabs } from "radix-ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useSearchParams, useNavigate } from "react-router";
import { api, type Identity } from "../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { isDemoAccount } from "../business-time";
import { Button } from "../../preview/ui/button";
import { Badge } from "../../preview/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardFooter,
} from "../../preview/ui/card";
import {
  Sparkles,
  RefreshCw,
  LoaderCircle,
  ArrowRight,
  Dumbbell,
  Utensils,
  Target,
  ChartNoAxesCombined,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import { StageBasis, basisLabels } from "./StageBasis";

type Props = {
  studentId: string;
  relationshipId: string;
  days: 7 | 30;
  unavailable: () => void;
};
type BasisKey = keyof typeof basisLabels;
const observationLabels = {
  training: "训练表现",
  nutrition: "饮食执行",
  goals: "目标进展",
};

export function StagePanel(props: Props) {
  const [params] = useSearchParams();
  const [open, setOpen] = useState(Boolean(params.get("stageReviewId")));
  return (
    <div className="stage-review-launcher">
      <div>
        <Sparkles size={18} aria-hidden="true" />
        <span>阶段复盘</span>
      </div>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden="true" />
        {params.get("stageReviewId") ? "查看复盘" : "开始复盘"}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="desk stage-review-sheet w-[min(920px,100vw)] sm:max-w-none gap-0 p-0">
          <SheetHeader className="border-b px-6 py-4 pr-14">
            <SheetTitle>AI 阶段复盘</SheetTitle>
            <SheetDescription>
              {props.days === 7 ? "近 7 天" : "近 30 天"} · 训练与营养
            </SheetDescription>
          </SheetHeader>
          {open && <Content {...props} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Content({ studentId, relationshipId, days, unavailable }: Props) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const reviewId = params.get("stageReviewId") ?? "";
  const [tab, setTab] = useState("result");
  const [mode, setMode] = useState<"live" | "sample">("live");
  const [consent, setConsent] = useState<"" | "fictional" | "authorized">(
    isDemoAccount() ? "fictional" : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const basisRoot = useRef<HTMLDivElement>(null);
  const requestKey = useRequestKey();
  const queryKey = ["stage-review", me.id, studentId, relationshipId, reviewId];
  const query = useQuery({
    queryKey,
    enabled: Boolean(reviewId),
    retry: false,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/stage-reviews/{reviewId}", {
          signal,
          params: { path: { reviewId } },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.state === "pending" ? 2000 : false,
    refetchIntervalInBackground: false,
  });
  useRefreshOnFocus(query.refetch, Boolean(reviewId));
  const denied = isAccessFailure(error) || isAccessFailure(query.error);
  const wrongContext = Boolean(
    query.data &&
    (query.data.studentId !== studentId ||
      query.data.relationshipId !== relationshipId),
  );
  const review = !denied && !wrongContext ? query.data : undefined;
  const sameWindow = !review || review.payload.progress.period.days === days;
  const pending = review?.state === "pending";
  const blocked =
    busy ||
    pending ||
    denied ||
    wrongContext ||
    Boolean(reviewId && query.isPending);
  const stale = Boolean(review?.conflicts.length || !sameWindow);
  const state = review?.state;
  const [previousState, setPreviousState] = useState(state);
  if (previousState !== state) {
    setPreviousState(state);
    if (state === "ready") {
      setError(undefined);
      setNotice("");
    }
  }
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    setNotice("");
    try {
      await action();
    } catch (reason) {
      setError(reason);
      if (isAccessFailure(reason)) {
        cache.removeQueries({ queryKey });
        unavailable();
      }
    } finally {
      setBusy(false);
    }
  }
  const generate = () =>
    void perform(async () => {
      const dataConsent = mode === "sample" ? "fictional" : consent;
      if (!dataConsent) return;
      const prepared = checked(
        await api.POST("/api/v1/students/{studentId}/stage-previews", {
          params: {
            path: { studentId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { relationshipId, days },
        }),
      );
      const id = prepared.id;
      const key = ["stage-review", me.id, studentId, relationshipId, id];
      cache.setQueryData(key, prepared);
      const next = new URLSearchParams(params);
      next.set("stageReviewId", id);
      setParams(next, { replace: true });
      setTab("result");
      if (mode === "live" && !prepared.configured) {
        setNotice("DeepSeek 尚未配置，请配置后重新生成。");
        return;
      }
      requestKey.resetKey();
      try {
        const result = checked(
          await api.POST("/api/v1/stage-reviews/{reviewId}/generate", {
            params: {
              path: { reviewId: id },
              header: {
                "X-FitNourish-Request": "web",
                "Idempotency-Key": requestKey.keyFor({ id, mode, dataConsent }),
              },
            },
            body: { mode, dataConsent },
          }),
        );
        cache.setQueryData(key, result);
      } finally {
        void cache.invalidateQueries({ queryKey: key });
      }
    });
  const createDraft = (adjustmentIndex: number) =>
    void perform(async () => {
      const result = checked(
        await api.POST("/api/v1/stage-reviews/{reviewId}/drafts", {
          params: {
            path: { reviewId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { adjustmentIndex, safetyConfirmed: true },
        }),
      );
      void navigate(`/coach/drafts/${result.id}`);
    });
  function showBasis(key: BasisKey) {
    setTab("basis");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const target = basisRoot.current?.querySelector<HTMLElement>(
          "#stage-basis-" + key,
        );
        if (!target) return;
        if (target instanceof HTMLDetailsElement) target.open = true;
        target.scrollIntoView({ block: "start", behavior: "smooth" });
      }),
    );
  }
  const findings = review?.proposal?.findings ?? [];
  const highlights = findings
    .filter((item) =>
      ["training", "nutrition", "goals"].includes(item.basisKey),
    )
    .slice(0, 3);
  const otherFindings = findings.filter((item) => !highlights.includes(item));
  const showOptions = !pending && !busy;
  return (
    <Tabs.Root
      value={tab}
      onValueChange={setTab}
      className="stage-review-content"
    >
      <Tabs.List className="stage-review-tabs" aria-label="阶段复盘内容">
        <Tabs.Trigger value="result">复盘结论</Tabs.Trigger>
        <Tabs.Trigger value="basis" disabled={!review}>
          数据依据
        </Tabs.Trigger>
      </Tabs.List>
      <div className="stage-review-notices">
        <ErrorNotice error={error ?? query.error} />
        {notice && <p role="status">{notice}</p>}
        {wrongContext && (
          <p role="alert">这条复盘属于其他学员，请从对应学员打开。</p>
        )}
      </div>
      <Tabs.Content value="result" className="stage-review-scroll">
        {busy || pending || Boolean(reviewId && query.isPending) ? (
          <div className="stage-review-loading" role="status">
            <LoaderCircle className="animate-spin" />
            <strong>{busy || pending ? "正在整理复盘" : "正在载入复盘"}</strong>
            <p>完成后展示结论和下一步建议</p>
          </div>
        ) : review?.proposal ? (
          <div className="stage-result-layout">
            <section
              className="stage-result-summary"
              aria-labelledby="stage-conclusion"
            >
              <header>
                <h3 id="stage-conclusion">
                  <Sparkles size={18} />
                  本阶段结论
                </h3>
                <Badge variant="secondary">
                  {review.mode === "sample" ? "演示样例" : "DeepSeek"}
                </Badge>
              </header>
              <ReadableText text={review.proposal.summary} />
              <div className="stage-result-samples">
                <span>
                  <Dumbbell size={14} />
                  {review.payload.samples.trainingDaysWithValidSets} 天训练记录
                </span>
                <span>
                  <Utensils size={14} />
                  {review.payload.samples.nutritionDaysWithActual} 天饮食记录
                </span>
              </div>
            </section>
            {highlights.length > 0 && (
              <section className="stage-observations" aria-label="关键观察">
                {highlights.map((item, index) => {
                  const Icon =
                    item.basisKey === "training"
                      ? Dumbbell
                      : item.basisKey === "nutrition"
                        ? Utensils
                        : Target;
                  return (
                    <article key={index}>
                      <header>
                        <strong>
                          <Icon size={16} />
                          {observationLabels[
                            item.basisKey as keyof typeof observationLabels
                          ] ?? basisLabels[item.basisKey]}
                        </strong>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => showBasis(item.basisKey)}
                        >
                          查看依据
                        </Button>
                      </header>
                      <ReadableText text={item.text} />
                    </article>
                  );
                })}
              </section>
            )}
            <section
              className="stage-next-actions"
              aria-labelledby="stage-next-title"
            >
              <h3 id="stage-next-title">下一步怎么安排</h3>
              <div className="stage-adjustment-grid">
                {review.proposal.adjustments.map((item, index) => (
                  <Card
                    key={index}
                    className="stage-next-card gap-4 py-4 shadow-none"
                  >
                    <CardHeader className="px-4">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        {item.kind === "training" ? (
                          <Dumbbell size={17} />
                        ) : (
                          <Utensils size={17} />
                        )}
                        {item.kind === "training" ? "训练安排" : "饮食安排"}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col gap-3 px-4">
                      <ReadableText text={item.instruction} />
                      <div className="stage-evidence-links">
                        {item.basisKeys.map((key) => (
                          <Button
                            key={key}
                            variant="link"
                            size="sm"
                            className="h-auto p-0 text-xs"
                            onClick={() => showBasis(key)}
                          >
                            {basisLabels[key]}
                          </Button>
                        ))}
                      </div>
                    </CardContent>
                    <CardFooter className="justify-end px-4">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={blocked || stale || review.state !== "ready"}
                        aria-describedby="stage-review-state"
                        onClick={() => createDraft(index)}
                      >
                        去编排{item.kind === "training" ? "训练" : "营养"}
                        <ArrowRight />
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
              {!review.proposal.adjustments.length && (
                <p>本次无需调整，可继续执行现有安排。</p>
              )}
            </section>
            {otherFindings.length > 0 && (
              <details className="stage-secondary-notes">
                <summary>更多观察 · {otherFindings.length} 项</summary>
                {otherFindings.map((item, index) => (
                  <div key={index}>
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto px-0"
                      onClick={() => showBasis(item.basisKey)}
                    >
                      {basisLabels[item.basisKey]}
                    </Button>
                    <p>{item.text}</p>
                  </div>
                ))}
              </details>
            )}
            {review.proposal.unresolvedIssues.length > 0 && (
              <details className="stage-secondary-notes">
                <summary>
                  补充说明 · {review.proposal.unresolvedIssues.length} 项
                </summary>
                <ul>
                  {review.proposal.unresolvedIssues.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ) : review?.state === "failed" ? (
          <div className="stage-review-loading">
            <RefreshCw />
            <strong>这次复盘未完成</strong>
            <p>{review.problem?.message || "请重新生成。"}</p>
          </div>
        ) : query.isError ? (
          <div className="stage-review-loading">
            <Button variant="outline" onClick={() => void query.refetch()}>
              重新载入复盘
            </Button>
          </div>
        ) : (
          <div className="stage-review-empty">
            <ChartNoAxesCombined size={32} />
            <h3>把记录变成下一步安排</h3>
            <p>
              结合近 {days} 天的训练、饮食和阶段目标，生成复盘结论与编排建议。
            </p>
            <div>
              <span>
                <Dumbbell size={16} />
                训练执行
              </span>
              <span>
                <Utensils size={16} />
                饮食记录
              </span>
              <span>
                <Target size={16} />
                阶段目标
              </span>
            </div>
          </div>
        )}
        {showOptions && (
          <details className="stage-secondary-notes stage-generation-settings">
            <summary>生成设置</summary>
            <div className="stage-generation-options">
              <div className="stage-option">
                <label htmlFor="stage-mode">生成方式</label>
                <Select
                  value={mode}
                  onValueChange={(value) => setMode(value as "live" | "sample")}
                  disabled={blocked}
                >
                  <SelectTrigger id="stage-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="live">DeepSeek</SelectItem>
                    <SelectItem value="sample">演示样例</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {!isDemoAccount() && mode === "live" && (
                <div className="stage-option">
                  <label htmlFor="stage-consent">本次发送的资料</label>
                  <Select
                    value={consent}
                    onValueChange={(value) =>
                      setConsent(value as "fictional" | "authorized")
                    }
                    disabled={blocked}
                  >
                    <SelectTrigger id="stage-consent">
                      <SelectValue placeholder="选择资料范围" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fictional">模拟资料</SelectItem>
                      <SelectItem value="authorized">
                        已获授权的学员资料
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          </details>
        )}
        {!isDemoAccount() &&
          !consent &&
          mode === "live" &&
          !pending &&
          !busy && (
            <p className="stage-scope-hint">
              在生成设置中选择本次资料范围即可生成。
            </p>
          )}
      </Tabs.Content>
      <Tabs.Content value="basis" className="stage-review-scroll">
        <div ref={basisRoot}>
          {review && <StageBasis payload={review.payload} />}
        </div>
      </Tabs.Content>
      <footer className="stage-review-footer">
        <span id="stage-review-state" role="status">
          {stale
            ? "记录或时段已更新，重新生成后可编排"
            : pending || busy
              ? "处理中…"
              : mode === "sample"
                ? "演示样例"
                : "DeepSeek"}
        </span>
        <Button
          disabled={blocked || (mode === "live" && !consent)}
          onClick={generate}
        >
          {busy || pending ? (
            <LoaderCircle className="animate-spin" />
          ) : review?.proposal ? (
            <RefreshCw />
          ) : (
            <Sparkles />
          )}
          {review?.proposal ? "重新生成复盘" : "生成复盘"}
        </Button>
      </footer>
    </Tabs.Root>
  );
}

function ReadableText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const lengthy = text.length > 150;
  return (
    <div className="stage-readable-text">
      <p className={lengthy && !expanded ? "line-clamp-3" : undefined}>
        {text}
      </p>
      {lengthy && (
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0 text-xs"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : "展开全文"}
        </Button>
      )}
    </div>
  );
}
