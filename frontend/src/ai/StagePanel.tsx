import { useState, type ReactNode } from "react";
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
import { Button } from "../../preview/ui/button";
import {
  Sparkles,
  RefreshCw,
  LoaderCircle,
  ArrowRight,
  Dumbbell,
  Utensils,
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
import { Checkbox } from "../../preview/ui/checkbox";
import { StageBasis, basisLabels } from "./StageBasis";
type Props = {
  studentId: string;
  relationshipId: string;
  days: 7 | 30;
  unavailable: () => void;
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
        <SheetContent className="desk stage-review-sheet w-[min(1120px,100vw)] sm:max-w-none gap-0 p-0">
          <SheetHeader className="border-b px-6 py-4 pr-14">
            <SheetTitle>AI 阶段复盘</SheetTitle>
            <SheetDescription>
              {props.days === 7 ? "近 7 天" : "近 30 天"} · 核对记录与阶段目标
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
  const [mode, setMode] = useState<"" | "live" | "sample">("");
  const [consent, setConsent] = useState<"" | "fictional" | "authorized">("");
  const [confirmed, setConfirmed] = useState(false);
  const [safety, setSafety] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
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
  const sameWindow = review?.payload.progress.period.days === days;
  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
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
  function preview() {
    void perform(async () => {
      const result = checked(
        await api.POST("/api/v1/students/{studentId}/stage-previews", {
          params: {
            path: { studentId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { relationshipId, days },
        }),
      );
      cache.setQueryData(
        ["stage-review", me.id, studentId, relationshipId, result.id],
        result,
      );
      setConfirmed(false);
      setMode("");
      setConsent("");
      setSafety(false);
      requestKey.resetKey();
      const next = new URLSearchParams(params);
      next.set("stageReviewId", result.id);
      setParams(next, { replace: true });
    });
  }
  function generate() {
    void perform(async () => {
      if (!review || !consent || !mode) return;
      const result = checked(
        await api.POST("/api/v1/stage-reviews/{reviewId}/generate", {
          params: {
            path: { reviewId },
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": requestKey.keyFor({ reviewId, mode, consent }),
            },
          },
          body: { mode, dataConsent: consent },
        }),
      );
      cache.setQueryData(queryKey, result);
      setSafety(false);
    });
  }
  function createDraft(adjustmentIndex: number) {
    void perform(async () => {
      const result = checked(
        await api.POST("/api/v1/stage-reviews/{reviewId}/drafts", {
          params: {
            path: { reviewId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { adjustmentIndex, safetyConfirmed: safety },
        }),
      );
      navigate(`/coach/drafts/${result.id}`);
    });
  }
  return (
    <section className="stage-review-content" aria-label="AI阶段复盘操作">
      <ErrorNotice error={error ?? query.error} />
      {wrongContext && (
        <p role="alert">这条复盘属于其他学员或指导关系，请重新预览。</p>
      )}
      <div className="stage-review-toolbar">
        <span>
          {query.isPending && reviewId
            ? "正在读取复盘…"
            : review?.state === "pending"
              ? "复盘生成中"
              : review
                ? "本次复盘资料"
                : "准备本时段的训练、营养和目标"}
        </span>
        <Button
          variant={review ? "ghost" : "default"}
          size="sm"
          disabled={
            busy || denied || query.isFetching || review?.state === "pending"
          }
          onClick={preview}
        >
          {review ? (
            <RefreshCw aria-hidden="true" />
          ) : (
            <Sparkles aria-hidden="true" />
          )}
          {busy ? "处理中…" : review ? "更新复盘资料" : "准备复盘资料"}
        </Button>
      </div>
      {query.error && !denied && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy || query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw aria-hidden="true" />
          重试读取复盘
        </Button>
      )}
      {review && (
        <>
          {!sameWindow && (
            <p role="alert">此结果使用另一统计区间，请重新预览当前区间。</p>
          )}

          {review.state === "preview" && (
            <fieldset
              disabled={busy || !sameWindow}
              className="stage-generation-form"
            >
              <div className="stage-generation-options">
                <div className="stage-option">
                  <label htmlFor="stage-mode">生成方式</label>
                  <Select
                    value={mode}
                    disabled={busy || !sameWindow}
                    onValueChange={(value) => {
                      setMode(value as "live" | "sample");
                      setConfirmed(false);
                    }}
                  >
                    <SelectTrigger id="stage-mode" className="w-full">
                      <SelectValue placeholder="选择生成方式" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="live" disabled={!review.configured}>
                        DeepSeek{review.configured ? "" : "（未配置）"}
                      </SelectItem>
                      <SelectItem value="sample">
                        演示样例（非模型生成）
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {!review.configured && <small>真实模型未配置</small>}
                </div>
                <div className="stage-option">
                  <label htmlFor="stage-consent">资料范围</label>
                  <Select
                    value={consent}
                    disabled={busy || !sameWindow}
                    onValueChange={(value) => {
                      setConsent(value as "fictional" | "authorized");
                      setConfirmed(false);
                    }}
                  >
                    <SelectTrigger id="stage-consent" className="w-full">
                      <SelectValue placeholder="选择授权范围" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fictional">仅虚构演示资料</SelectItem>
                      <SelectItem value="authorized">已取得学员授权</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="stage-generation-actions">
                <label htmlFor="stage-confirmed">
                  <Checkbox
                    id="stage-confirmed"
                    checked={confirmed}
                    onCheckedChange={(value) => setConfirmed(value === true)}
                  />
                  已核对资料及授权范围
                </label>
                <Button
                  disabled={
                    busy ||
                    !sameWindow ||
                    !confirmed ||
                    !consent ||
                    !mode ||
                    (mode === "live" && !review.configured)
                  }
                  onClick={generate}
                >
                  <Sparkles aria-hidden="true" />
                  生成阶段复盘
                </Button>
              </div>
            </fieldset>
          )}
          {review.state === "pending" && (
            <p className="stage-generating" role="status">
              <LoaderCircle
                className="animate-spin"
                size={18}
                aria-hidden="true"
              />
              正在生成阶段复盘…
            </p>
          )}
          {review.problem && (
            <p role="alert">
              {review.problem.message}{" "}
              原计划和草稿未改变，可以重新预览或手工继续。
            </p>
          )}
          {review.conflicts.map((item, i) => (
            <p role="alert" key={i}>
              {item.message}
            </p>
          ))}
          {review.proposal && (
            <section className="stage-proposal" aria-label="阶段复盘结果">
              <h3>阶段复盘结果</h3>
              <p>
                {review.mode === "sample"
                  ? "演示样例，非真实模型"
                  : "真实模型输出，待教练审核"}{" "}
                · {review.model}
              </p>
              {review.usage && (
                <details className="stage-small-details">
                  <summary>生成用量</summary>
                  <p>{String(review.usage.totalTokens)} tokens</p>
                </details>
              )}

              <p className="stage-proposal-summary">
                {review.proposal.summary}
              </p>
              {review.proposal.findings.map((item, i) => (
                <p key={i}>
                  <BasisLink basisKey={item.basisKey}>
                    {basisLabels[item.basisKey]}
                  </BasisLink>
                  ：{item.text}
                </p>
              ))}
              {review.proposal.unresolvedIssues.map((item, i) => (
                <p key={i} role="alert">
                  未解决：{item}
                </p>
              ))}
              <label className="stage-safety-confirm" htmlFor="stage-safety">
                <Checkbox
                  id="stage-safety"
                  checked={safety}
                  onCheckedChange={(value) => setSafety(value === true)}
                />
                已核对依据与建议，仅新建待审草稿
              </label>
              {review.proposal.adjustments.length === 0 && (
                <p>本次没有可转草稿的调整建议。</p>
              )}
              {review.proposal.adjustments.map((item, index) => (
                <section
                  className="stage-adjustment"
                  key={index}
                  aria-label={`调整建议${index + 1}`}
                >
                  <h4>
                    {item.kind === "training" ? (
                      <Dumbbell size={16} aria-hidden="true" />
                    ) : (
                      <Utensils size={16} aria-hidden="true" />
                    )}
                    {item.kind === "training" ? "训练" : "营养"}调整建议
                  </h4>
                  <p>{item.instruction}</p>
                  <p>
                    依据：
                    {item.basisKeys.map((key) => (
                      <BasisLink key={key} basisKey={key}>
                        {basisLabels[key]}{" "}
                      </BasisLink>
                    ))}
                  </p>
                  <Button
                    disabled={
                      busy ||
                      !safety ||
                      !sameWindow ||
                      review.state !== "ready" ||
                      review.conflicts.length > 0 ||
                      review.proposal!.unresolvedIssues.length > 0
                    }
                    onClick={() => createDraft(index)}
                  >
                    转为{item.kind === "training" ? "训练" : "营养"}草稿
                    <ArrowRight aria-hidden="true" />
                  </Button>
                </section>
              ))}
            </section>
          )}
          <StageBasis payload={review.payload} />
        </>
      )}
    </section>
  );
}

function BasisLink({
  basisKey,
  children,
}: {
  basisKey: keyof typeof basisLabels;
  children: ReactNode;
}) {
  return (
    <a
      href={"#stage-basis-" + basisKey}
      onClick={(event) => {
        const target = event.currentTarget
          .closest(".stage-review-content")
          ?.querySelector<HTMLElement>("#stage-basis-" + basisKey);
        if (!target) return;
        event.preventDefault();
        if (target instanceof HTMLDetailsElement) target.open = true;
        target.scrollIntoView({ block: "start", behavior: "smooth" });
      }}
    >
      {children}
    </a>
  );
}
