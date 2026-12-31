import { useState } from "react";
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
import { Button } from "../ui";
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
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>AI 阶段复盘</summary>
      {open && <Content {...props} />}
    </details>
  );
}

function Content({ studentId, relationshipId, days, unavailable }: Props) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const reviewId = params.get("stageReviewId") ?? "";
  const [mode, setMode] = useState<"live" | "sample">("live");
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
      setSafety(false);
      requestKey.resetKey();
      const next = new URLSearchParams(params);
      next.set("stageReviewId", result.id);
      setParams(next, { replace: true });
    });
  }
  function generate() {
    void perform(async () => {
      if (!review || !consent) return;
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
    <section aria-label="AI阶段复盘操作">
      <p>
        只使用本时段统计和阶段目标。生成前核对实际输入；AI解读与服务端依据分开。建议仅新建待审私人草稿。
      </p>
      <ErrorNotice error={error ?? query.error} />
      {wrongContext && (
        <p role="alert">这条复盘属于其他学员或指导关系，请重新预览。</p>
      )}
      <Button disabled={busy || denied} onClick={preview}>
        预览复盘输入
      </Button>
      {review && (
        <>
          {!sameWindow && (
            <p role="alert">此结果使用另一统计区间，请重新预览当前区间。</p>
          )}
          <StageBasis payload={review.payload} />
          {review.state === "preview" && (
            <fieldset disabled={busy || !sameWindow} className="step-fields">
              <label htmlFor="stage-mode">复盘生成方式</label>
              <select
                id="stage-mode"
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as typeof mode);
                  setConfirmed(false);
                }}
              >
                <option value="live">真实模型 DeepSeek</option>
                <option value="sample">演示样例（非真实模型）</option>
              </select>
              {mode === "live" && !review.configured && (
                <p>尚未配置真实模型，可继续手工处理或显式选择样例。</p>
              )}
              <label htmlFor="stage-consent">复盘资料授权</label>
              <select
                id="stage-consent"
                value={consent}
                onChange={(e) => {
                  setConsent(e.target.value as typeof consent);
                  setConfirmed(false);
                }}
              >
                <option value="">请选择本次数据范围</option>
                <option value="fictional">仅虚构演示资料</option>
                <option value="authorized">已取得学员授权</option>
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                已核对复盘输入及授权范围
              </label>
              <Button
                disabled={
                  !confirmed ||
                  !consent ||
                  (mode === "live" && !review.configured)
                }
                onClick={generate}
              >
                生成阶段复盘
              </Button>
            </fieldset>
          )}
          {review.state === "pending" && (
            <p role="status">
              正在生成阶段复盘…离开后可通过本页链接恢复，勿重复新建请求。
            </p>
          )}
          <Button
            className="secondary"
            disabled={busy}
            onClick={() => void query.refetch()}
          >
            刷新复盘状态
          </Button>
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
            <section aria-label="阶段复盘结果">
              <h3>阶段复盘结果</h3>
              <p>
                {review.mode === "sample"
                  ? "演示样例，非真实模型"
                  : "真实模型输出，待教练审核"}{" "}
                · {review.model}
              </p>
              {review.usage && (
                <p>实际用量：{String(review.usage.totalTokens)} tokens</p>
              )}
              <p>
                以下为AI解读，需逐条对照上方固定依据；不能据此作医疗或自动调整判断。
              </p>
              <p>{review.proposal.summary}</p>
              {review.proposal.findings.map((item, i) => (
                <p key={i}>
                  <a href={`#stage-basis-${item.basisKey}`}>
                    {basisLabels[item.basisKey]}
                  </a>
                  ：{item.text}
                </p>
              ))}
              {review.proposal.unresolvedIssues.map((item, i) => (
                <p key={i} role="alert">
                  未解决：{item}
                </p>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={safety}
                  onChange={(e) => setSafety(e.target.checked)}
                />
                已核对依据、缺失项与调整建议，仅新建待审草稿
              </label>
              {review.proposal.adjustments.length === 0 && (
                <p>本次没有可转草稿的调整建议。</p>
              )}
              {review.proposal.adjustments.map((item, index) => (
                <section key={index} aria-label={`调整建议${index + 1}`}>
                  <h4>{item.kind === "training" ? "训练" : "营养"}调整建议</h4>
                  <p>{item.instruction}</p>
                  <p>
                    依据：
                    {item.basisKeys.map((key) => (
                      <a key={key} href={`#stage-basis-${key}`}>
                        {basisLabels[key]}{" "}
                      </a>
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
                  </Button>
                </section>
              ))}
            </section>
          )}
        </>
      )}
    </section>
  );
}
