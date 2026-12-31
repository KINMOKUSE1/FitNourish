import { useState } from "react";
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
import { Button, Input } from "../ui";
import type { Draft } from "../plans/types";

type Review = components["schemas"]["AIReviewView"];
type Preview = components["schemas"]["AIInputPreview"];
type Resource = { versionId: string; name: string };
type Props = {
  draft: Draft;
  dirty: boolean;
  disabled: boolean;
  replaceVersionId?: string;
  adopt: (draft: Draft) => void;
  lockEditor: (locked: boolean) => void;
  unavailable: (reason: unknown) => void;
};

export function AIPanel(props: Props) {
  const [params] = useSearchParams();
  const [open, setOpen] = useState(Boolean(params.get("aiReviewId")));
  return (
    <details
      open={open}
      onToggle={(event) => {
        const panel = event.currentTarget;
        setOpen(panel.open);
        if (panel.open) panel.scrollIntoView?.({ block: "start" });
      }}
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
}: Props) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const reviewId = params.get("aiReviewId") ?? "";
  const [mode, setMode] = useState<"live" | "sample">("live");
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
        })),
        nextCursor: result.nextCursor,
      };
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const result = !isAccessFailure(query.error) ? query.data : undefined;
  const payload = preview?.payload ?? result?.payload;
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
      requestKey.resetKey();
      const next = new URLSearchParams(params);
      if (prepared.previewId) next.set("aiReviewId", prepared.previewId);
      else next.delete("aiReviewId");
      setParams(next, { replace: true });
    });
  const generate = () =>
    perform(async () => {
      if (!reviewId || !consent) return;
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
  return (
    <section aria-label="AI 辅助计划">
      <p>
        使用已保存的草稿和资料。先预览实际发送内容，再选择资料授权；结果经你审核采纳后才进入草稿，交付仍需另外确认。
      </p>
      <ErrorNotice error={error ?? query.error} />
      {notice && <p role="status">{notice}</p>}
      {dirty && (
        <p role="status">
          存在未保存人工修改。AI不能覆盖这些输入，请先保存或自行撤回修改，再重新预览。
        </p>
      )}
      <fieldset disabled={busy || disabled} className="step-fields">
        <label htmlFor="ai-mode">生成方式</label>
        <select
          id="ai-mode"
          value={mode}
          onChange={(event) => setMode(event.target.value as "live" | "sample")}
        >
          <option value="live">真实模型（DeepSeek）</option>
          <option value="sample">演示样例（预制，非真实模型）</option>
        </select>
        {mode === "sample" && (
          <p>
            预制单次安排仅用于走查，不理解自然语言。与实时模型结果分别标记。
          </p>
        )}
        <Input
          id="ai-resource-search"
          label="AI 可用资源搜索"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
        />
        <Button
          className="secondary"
          type="button"
          onClick={() => setSearch(searchInput.trim())}
        >
          搜索可用资源
        </Button>
        <ErrorNotice error={catalogue.error} />
        <p>
          仅批准勾选的{draft.kind === "training" ? "动作" : "食物"}
          供本次使用；已选 {Object.keys(selected).length}/100。
        </p>
        {catalogue.data?.pages
          .flatMap((page) => page.items)
          .map((resource) => (
            <label key={resource.versionId} className="check">
              <input
                type="checkbox"
                checked={Boolean(selected[resource.versionId])}
                onChange={(event) => {
                  setInputEdited(true);
                  setInputChecked(false);
                  setSelected((current) => {
                    const next = { ...current };
                    if (event.target.checked)
                      next[resource.versionId] = resource;
                    else delete next[resource.versionId];
                    return next;
                  });
                }}
              />
              允许使用 {resource.name}
            </label>
          ))}
        {catalogue.hasNextPage && (
          <Button
            className="secondary"
            type="button"
            disabled={catalogue.isFetchingNextPage}
            onClick={() => void catalogue.fetchNextPage()}
          >
            更多可用资源
          </Button>
        )}
        {Object.keys(selected).length > 0 && (
          <p>
            已选：
            {Object.values(selected)
              .map((item) => item.name)
              .join("、")}
          </p>
        )}
        <label htmlFor="ai-instruction">AI 修改要求</label>
        <textarea
          id="ai-instruction"
          maxLength={2000}
          value={instruction}
          onChange={(event) => {
            setInstruction(event.target.value);
            setInputEdited(true);
            setInputChecked(false);
          }}
        />
        <label htmlFor="ai-risk-review">已知限制核对说明</label>
        <textarea
          id="ai-risk-review"
          maxLength={2000}
          value={riskReview}
          onChange={(event) => {
            setRiskReview(event.target.value);
            setInputEdited(true);
            setInputChecked(false);
          }}
        />
        <p>
          有已知伤病或过敏时，说明核对和处理方式；未知信息先与学员确认。器械与食物原料仍需教练核对。
        </p>
        <Button
          type="button"
          disabled={
            dirty || !instruction.trim() || Object.keys(selected).length > 100
          }
          onClick={() => void prepare()}
        >
          预览将使用的数据
        </Button>
      </fieldset>
      {conflictList.map((item, index) => (
        <p role="alert" key={`${item.code}:${index}`}>
          {item.message}
          {item.fields && `：${Object.values(item.fields).flat().join("、")}`}
        </p>
      ))}
      {payload && !isAccessFailure(query.error) && (
        <section aria-label="AI 输入预览">
          <h3>将使用的数据</h3>
          {inputEdited && (
            <p role="status">输入已改变，请重新预览并核对后继续。</p>
          )}
          <p>
            仅包含必要资料、年龄、日期、选定公共资源、已保存草稿与修改要求。不含账号标识、生日、照片、聊天及私人备注；请核对自由文本中是否仍有无关个人信息。
          </p>
          <details>
            <summary>查看实际发送内容</summary>
            <JSONDetails value={payload} />
          </details>
          {preview?.configured === false && (
            <p>真实模型凭据尚未配置，仍可手工继续或显式选择演示样例。</p>
          )}
          <label htmlFor="ai-consent">本次资料授权</label>
          <select
            id="ai-consent"
            value={consent}
            disabled={busy || result?.state !== "preview"}
            onChange={(event) =>
              setConsent(event.target.value as typeof consent)
            }
          >
            <option value="">请选择后继续</option>
            <option value="fictional">本次全部为虚构演示资料</option>
            <option value="authorized">已取得学员授权发送这些必要资料</option>
          </select>
          <label className="check">
            <input
              type="checkbox"
              checked={inputChecked}
              disabled={busy || result?.state !== "preview"}
              onChange={(event) => setInputChecked(event.target.checked)}
            />
            我已核对预览内容
          </label>
          <Button
            type="button"
            disabled={
              busy ||
              disabled ||
              dirty ||
              !inputReady ||
              !consent ||
              !inputChecked
            }
            onClick={() => void generate()}
          >
            生成待审建议
          </Button>
        </section>
      )}
      {busy && <p role="status">正在处理，原草稿不会自动改变…</p>}
      {result && (
        <section aria-label="AI 审核结果">
          <h3>建议状态</h3>
          {result.mode && (
            <p>
              {result.mode === "sample"
                ? "演示样例，非真实模型"
                : "真实模型调用"}{" "}
              · {result.model ?? "等待响应"} ·{" "}
              {result.dataConsent === "fictional"
                ? "虚构演示资料"
                : "已授权资料"}
            </p>
          )}
          {result.state === "pending" && (
            <p role="status">
              请求处理中；可继续人工编辑，保存后原请求不会覆盖新稿。
            </p>
          )}
          {result.state === "failed" && (
            <p role="alert">
              {result.problem?.message ?? "生成失败，原草稿保留。"}
              可重新预览重试，或继续手工编辑。
            </p>
          )}
          {result.state === "accepted" && (
            <p>这条建议已采纳为私人草稿，尚未交付。</p>
          )}
          {result.state === "rejected" && <p>这条建议已拒绝。</p>}
          {result.usage && (
            <p>
              供应商报告用量：{String(result.usage.totalTokens ?? "未知")}{" "}
              tokens。
            </p>
          )}
          {result.proposal && (
            <>
              <p>{result.proposal.summary}</p>
              <div className="ai-comparison">
                <section aria-label="已载入草稿内容">
                  <h4>已载入草稿（修订 {draft.revision}）</h4>
                  <PlanSummary value={draft} names={names} />
                </section>
                <section aria-label="AI建议内容">
                  <h4>AI建议内容</h4>
                  <PlanSummary value={result.proposal} names={names} />
                </section>
              </div>
            </>
          )}
          {result.conflicts.map((item, index) => (
            <p role="alert" key={`${item.code}:${index}`}>
              {item.message}
            </p>
          ))}
          {result.state === "ready" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={safety}
                  onChange={(event) => setSafety(event.target.checked)}
                  disabled={busy || disabled}
                />
                我已审核日期、计量、资源与限制
              </label>
              <Button
                type="button"
                disabled={
                  busy ||
                  disabled ||
                  dirty ||
                  !safety ||
                  result.conflicts.length > 0 ||
                  draft.revision !== result.basedOnRevision
                }
                onClick={() => void decide("accept")}
              >
                采纳到草稿
              </Button>
              <Button
                type="button"
                disabled={busy || disabled}
                onClick={() => void decide("reject")}
              >
                拒绝建议
              </Button>
            </>
          )}
          <Button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={() => void query.refetch()}
          >
            刷新建议状态
          </Button>
        </section>
      )}
    </section>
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
  return (
    <>
      <p>
        {value.startsOn ?? "未设置"}—{value.endsOn ?? "未设置"}
      </p>
      {value.kind === "training" ? (
        <ul>
          {value.content?.sessions?.map((session, index) => (
            <li key={session.id ?? index}>
              {session.day} · {session.title}
              <ul>
                {session.exercises?.map((exercise, exerciseIndex) => (
                  <li key={exercise.id ?? exerciseIndex}>
                    {names[exercise.exerciseVersionId ?? ""] ??
                      `未核实动作 ${exerciseIndex + 1}`}
                    ：
                    {exercise.sets?.map((set, setIndex) => (
                      <span key={setIndex}>
                        第{setIndex + 1}组{" "}
                        {set.kg != null ? `${set.kg} kg × ` : ""}
                        {set.reps != null
                          ? `${set.reps} 次`
                          : `${set.seconds} 秒`}{" "}
                        · 休息 {set.restSeconds} 秒；
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : (
        <ul>
          {value.content?.days?.map((day, index) => (
            <li key={day.id ?? index}>
              {day.day} · 目标 {day.targets?.energyKcal ?? "未设置"}{" "}
              kcal，蛋白质 {day.targets?.proteinG ?? "未设置"} g，脂肪{" "}
              {day.targets?.fatG ?? "未设置"} g，碳水{" "}
              {day.targets?.carbohydrateG ?? "未设置"} g
              <ul>
                {day.meals?.map((meal, mealIndex) => (
                  <li key={meal.id ?? mealIndex}>
                    {meal.name}：
                    {meal.items
                      ?.map(
                        (item) =>
                          `${names[item.foodVersionId ?? ""] ?? "未核实食物"} ${item.grams} g`,
                      )
                      .join("、")}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>核对全部内容与资源标识</summary>
        <JSONDetails value={value.content} />
      </details>
    </>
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
