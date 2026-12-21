import { lazy, Suspense, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { api, type Identity } from "./api";
import { Button } from "./ui";
import {
  checked,
  ErrorNotice,
  useRefreshOnFocus,
  isAccessFailure,
} from "./requests";
import { metrics, type Measurement, type Metric } from "./metrics/fields";
import { MeasurementEditor } from "./metrics/MeasurementEditor";
import { GoalEditor } from "./metrics/GoalEditor";
const Trend = lazy(() => import("./metrics/Trend"));
const modes = {
  no_stage: "尚未开始目标阶段。",
  no_target: "未设数字目标，查看趋势与时间进度。",
  no_baseline: "阶段开始时没有体重测量，暂不计算百分比。",
  no_latest: "尚无最新体重。",
  maintain: "保持目标：起始值与目标相同，查看实际变化。",
  progress: "按阶段起点、目标和最新体重计算，进度条限制在 0–100%。",
};

export function BodyPage() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params] = useSearchParams();
  return (
    <BodyContent
      key={`${me.id}:${studentId}:${params.get("relationshipId")}`}
      studentId={studentId}
    />
  );
}
function BodyContent({ studentId }: { studentId: string }) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const [params] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const editable = me.role === "student";
  const [metric, setMetric] = useState<Metric>("weight_kg");
  const [editing, setEditing] = useState<Measurement>();
  const prefix = ["body", me.id, studentId, relationshipId ?? "self"];
  const measurements = useInfiniteQuery({
    queryKey: [...prefix, "measurements", metric],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/measurements", {
          params: {
            path: { studentId },
            query: {
              metric,
              relationshipId,
              cursor: pageParam ?? undefined,
              limit: 30,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const goals = useInfiniteQuery({
    queryKey: [...prefix, "goals"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/goals", {
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(measurements.refetch);
  useRefreshOnFocus(goals.refetch);
  const error = measurements.error ?? goals.error;
  const page = goals.data?.pages[0];
  const items = measurements.data?.pages.flatMap((p) => p.items) ?? [];
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: prefix });
    await cache.invalidateQueries({ queryKey: ["student-profile", me.id] });
  };
  return (
    <section className="card home">
      <h1>身体测量与阶段目标{!editable && "（只读）"}</h1>
      <p>
        <Link
          to={
            editable
              ? "/student"
              : `/coach/students/${studentId}/profile${relationshipId ? `?relationshipId=${relationshipId}` : ""}`
          }
        >
          返回{editable ? "首页" : "学员档案"}
        </Link>
      </p>
      <ErrorNotice error={error} />
      {error && (
        <Button
          disabled={measurements.isFetching || goals.isFetching}
          onClick={() => void refresh()}
        >
          重试载入测量与目标
        </Button>
      )}
      {(measurements.isPending || goals.isPending) && (
        <p role="status">正在载入测量与目标…</p>
      )}
      {!isAccessFailure(error) && page && measurements.data && (
        <>
          <article aria-label="当前目标进度">
            <h2>当前阶段</h2>
            {page.current && (
              <p>
                {page.current.primaryGoal} · 开始于 {page.current.startsOn}
              </p>
            )}
            <p>{modes[page.summary.mode]}</p>
            {page.summary.progressPercent !== null && (
              <>
                <strong>{page.summary.progressPercent}%</strong>
                <progress
                  aria-label="目标进度"
                  value={page.summary.progressPercent}
                  max={100}
                />
              </>
            )}
            <dl className="profile-readonly">
              <div>
                <dt>起始体重</dt>
                <dd>{page.summary.baselineKg ?? "暂无"} kg</dd>
              </div>
              <div>
                <dt>最新体重</dt>
                <dd>{page.summary.latestKg ?? "暂无"} kg</dd>
              </div>
              <div>
                <dt>目标体重</dt>
                <dd>{page.summary.targetKg ?? "未设置"} kg</dd>
              </div>
              <div>
                <dt>实际变化</dt>
                <dd>{page.summary.actualChangeKg ?? "暂无"} kg</dd>
              </div>
            </dl>
            {page.summary.daysRemaining !== null && (
              <p>
                {page.summary.daysRemaining >= 0
                  ? `距截止日 ${page.summary.daysRemaining} 天`
                  : `已过截止日 ${-page.summary.daysRemaining} 天`}
              </p>
            )}
          </article>
          <label htmlFor="metric-filter">查看指标</label>
          <select
            id="metric-filter"
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value as Metric);
              setEditing(undefined);
            }}
          >
            {Object.entries(metrics).map(([key, text]) => (
              <option key={key} value={key}>
                {text}
              </option>
            ))}
          </select>
          {items.length > 0 ? (
            <Suspense fallback={<p>正在载入趋势图…</p>}>
              <Trend items={items} label={metrics[metric]} />
            </Suspense>
          ) : (
            <p>这个指标还没有测量记录。</p>
          )}
          <h2>测量历史</h2>
          <p>按测量时间倒序。图表展示已载入的记录，不把缺失值补为零。</p>
          <ul className="record-list">
            {items.map((item) => (
              <li key={item.id}>
                <span>
                  {new Date(item.measuredAt).toLocaleString()} ·{" "}
                  {metrics[item.metric]}：{item.value}
                </span>
                {editable && (
                  <Button onClick={() => setEditing(item)}>更正</Button>
                )}
              </li>
            ))}
          </ul>
          {measurements.hasNextPage && (
            <Button
              disabled={measurements.isFetchingNextPage}
              onClick={() => void measurements.fetchNextPage()}
            >
              载入更早测量
            </Button>
          )}
          {editable && (
            <MeasurementEditor
              key={editing?.id ?? metric}
              studentId={studentId}
              item={editing}
              metric={metric}
              saved={refresh}
              cancel={() => setEditing(undefined)}
              reload={async () => {
                const result = await measurements.refetch();
                return result.data?.pages
                  .flatMap((p) => p.items)
                  .find((item) => item.id === editing?.id);
              }}
            />
          )}
          {editable && (
            <GoalEditor
              studentId={studentId}
              current={page.current}
              saved={refresh}
            />
          )}
          <h2>目标阶段历史</h2>
          <ul className="record-list">
            {goals.data?.pages
              .flatMap((p) => p.items)
              .map((goal) => (
                <li key={goal.id}>
                  <span>
                    {goal.primaryGoal} · {goal.startsOn} · 起始{" "}
                    {goal.baselineKg ?? "暂无"} kg · 目标{" "}
                    {goal.targetWeightKg ?? "未设置"} kg ·{" "}
                    {goal.endedAt ? "已结束" : "当前阶段"}
                  </span>
                </li>
              ))}
          </ul>
          {goals.hasNextPage && (
            <Button
              disabled={goals.isFetchingNextPage}
              onClick={() => void goals.fetchNextPage()}
            >
              载入更早阶段
            </Button>
          )}
        </>
      )}
    </section>
  );
}
