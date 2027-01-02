import { lazy, Suspense, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Tabs } from "radix-ui";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Pencil,
  Plus,
  Scale,
  Target,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import type { Identity } from "../api";
import { goalsQuery, measurementsQuery } from "../private-queries";
import type { Goal, Measurement, Metric } from "../metrics/fields";
import { StudentGoalCard } from "./StudentGoalCard";
import {
  StudentGoalSheet,
  StudentMeasurementSheet,
  mobileMetrics,
} from "./StudentBodyEditors";
import { metricNumber as n } from "./body-display";
const Trend = lazy(() => import("../metrics/Trend"));
export function StudentBody() {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    [params, setParams] = useSearchParams();
  const metric: Metric = Object.hasOwn(
    mobileMetrics,
    params.get("metric") ?? "",
  )
    ? (params.get("metric") as Metric)
    : "weight_kg";
  const tab = params.get("tab") === "goals" ? "goals" : "measurements";
  const days = params.get("days") === "30" ? 30 : 7;
  const options = measurementsQuery(me.id, me.id, undefined, metric),
    goalOptions = goalsQuery(me.id, me.id);
  const measurements = useInfiniteQuery(options),
    goals = useInfiniteQuery(goalOptions);
  useRefreshOnFocus(measurements.refetch);
  useRefreshOnFocus(goals.refetch);
  const items = !isAccessFailure(measurements.error)
    ? [
        ...new Map(
          (measurements.data?.pages.flatMap((p) => p.items) ?? []).map((i) => [
            i.id,
            i,
          ]),
        ).values(),
      ].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt))
    : [];
  const page = !goals.error ? goals.data?.pages[0] : undefined;
  const latest = items[0],
    first = items.at(-1),
    change =
      latest && first && items.length > 1 ? latest.value - first.value : null;
  const [editing, setEditing] = useState<Measurement | "new">(),
    [goalEditing, setGoalEditing] = useState<Goal | null>(),
    [notice, setNotice] = useState("");
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next);
  };
  const refreshRelated = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["body", me.id] }),
      cache.invalidateQueries({ queryKey: ["student-profile", me.id] }),
      cache.invalidateQueries({ queryKey: ["progress", me.id] }),
    ]);
  };
  const savedMeasurement = async (value: Measurement) => {
    const target = measurementsQuery(me.id, me.id, undefined, value.metric);
    cache.setQueryData<typeof measurements.data>(target.queryKey, (current) =>
      current
        ? {
            ...current,
            pages: current.pages.map((p, index) => ({
              ...p,
              items:
                index === 0
                  ? [value, ...p.items.filter((i) => i.id !== value.id)]
                  : p.items.filter((i) => i.id !== value.id),
            })),
          }
        : current,
    );
    if (value.metric !== metric) update("metric", value.metric);
    setEditing(undefined);
    setNotice("测量已保存");
    void refreshRelated();
  };
  const savedGoal = async (_goal: Goal) => {
    setGoalEditing(undefined);
    setNotice("目标阶段已保存");
    await refreshRelated();
  };
  return (
    <div className="student-body-page">
      <div className="student-subpage-heading">
        <Button size="icon" variant="ghost" asChild>
          <Link to={`/student/progress?days=${days}`} aria-label="返回进度">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>体测与目标</h1>
        {tab === "measurements" && (
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus size={17} />
            记录
          </Button>
        )}
      </div>
      {notice && (
        <p className="student-saved-notice" role="status">
          {notice}
        </p>
      )}
      <Tabs.Root value={tab} onValueChange={(v) => update("tab", v)}>
        <Tabs.List className="student-segmented" aria-label="体测与目标分类">
          <Tabs.Trigger value="measurements">
            <Scale size={17} />
            体测记录
          </Tabs.Trigger>
          <Tabs.Trigger value="goals">
            <Target size={17} />
            阶段目标
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="measurements">
          <div className="student-metric-tabs" aria-label="体测指标">
            {Object.entries(mobileMetrics).map(([id, m]) => (
              <Button
                key={id}
                size="sm"
                variant="ghost"
                aria-pressed={metric === id}
                onClick={() => update("metric", id)}
              >
                {m.label}
              </Button>
            ))}
          </div>
          <ErrorNotice error={measurements.error} />
          {measurements.error && (
            <Button
              variant="outline"
              onClick={() => void measurements.refetch()}
            >
              重新加载体测
            </Button>
          )}
          {measurements.isPending && (
            <Skeleton className="h-72 w-full rounded-2xl" />
          )}
          {measurements.data && !isAccessFailure(measurements.error) && (
            <>
              <section className="student-measurement-chart">
                <div className="student-measurement-top">
                  <div>
                    <span>最新{mobileMetrics[metric].label}</span>
                    <h2>
                      {n(latest?.value)}
                      <small>{latest ? mobileMetrics[metric].unit : ""}</small>
                    </h2>
                    {latest && (
                      <time>
                        {new Date(latest.measuredAt).toLocaleString("zh-CN", {
                          timeZone: "Asia/Shanghai",
                          month: "long",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    )}
                  </div>
                  {change != null && (
                    <div className="student-measurement-change">
                      <span>已加载区间变化</span>
                      <strong>
                        {change > 0 ? "+" : ""}
                        {n(change)}
                        <small>{mobileMetrics[metric].unit}</small>
                      </strong>
                    </div>
                  )}
                </div>
                {items.length ? (
                  <Suspense fallback={<Skeleton className="h-52 w-full" />}>
                    <Trend
                      items={items}
                      label={mobileMetrics[metric].label}
                      height={215}
                    />
                  </Suspense>
                ) : (
                  <div className="student-measurement-empty">
                    <Scale size={31} />
                    <h3>还没有{mobileMetrics[metric].label}记录</h3>
                    <Button variant="outline" onClick={() => setEditing("new")}>
                      记下第一次测量
                      <Plus size={16} />
                    </Button>
                  </div>
                )}
              </section>
              <div className="student-section-line">
                <h2>测量历史</h2>
                <span className="student-muted-caption">
                  已加载 {items.length} 条
                </span>
              </div>
              <div className="student-measurement-history">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setEditing(item)}
                  >
                    <div>
                      <strong>
                        {new Date(item.measuredAt).toLocaleDateString("zh-CN", {
                          timeZone: "Asia/Shanghai",
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </strong>
                      <span>
                        {new Date(item.measuredAt).toLocaleTimeString("zh-CN", {
                          timeZone: "Asia/Shanghai",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <strong>
                      {n(item.value)}
                      <small>{mobileMetrics[metric].unit}</small>
                    </strong>
                    <Pencil size={14} />
                  </button>
                ))}
              </div>
              {measurements.hasNextPage && (
                <Button
                  className="w-full"
                  variant="ghost"
                  disabled={measurements.isFetchingNextPage}
                  onClick={() => void measurements.fetchNextPage()}
                >
                  {measurements.isFetchingNextPage
                    ? "加载中…"
                    : "加载更早的测量"}
                </Button>
              )}
            </>
          )}
          {page && (
            <StudentGoalCard
              page={page}
              compact
              edit={() => setGoalEditing(page.current)}
            />
          )}
        </Tabs.Content>
        <Tabs.Content value="goals">
          <ErrorNotice error={goals.error} />
          {goals.error && (
            <Button variant="outline" onClick={() => void goals.refetch()}>
              重新加载目标
            </Button>
          )}
          {goals.isPending && <Skeleton className="h-60 w-full rounded-2xl" />}
          {page && (
            <StudentGoalCard
              page={page}
              edit={() => setGoalEditing(page.current)}
            />
          )}
          {page && (
            <>
              <div className="student-section-line">
                <h2>走过的阶段</h2>
                <span className="student-muted-caption">按阶段回看</span>
              </div>
              <div className="student-goal-history">
                {goals.data?.pages
                  .flatMap((p) => p.items)
                  .map((goal) => (
                    <article key={goal.id}>
                      <i />
                      <div>
                        <span className="student-status-pill">
                          {goal.endedAt ? "已结束" : "当前阶段"}
                        </span>
                        <h3>{goal.primaryGoal}</h3>
                        <p>
                          <CalendarDays size={12} />
                          {goal.startsOn}
                          {goal.deadline ? ` — ${goal.deadline}` : " 起"}
                        </p>
                        <div>
                          <span>起始 {n(goal.baselineKg)} kg</span>
                          {goal.targetWeightKg != null && (
                            <span>
                              <ChevronRight size={12} />
                              目标 {n(goal.targetWeightKg)} kg
                            </span>
                          )}
                        </div>
                        {goal.otherGoals && <small>{goal.otherGoals}</small>}
                      </div>
                    </article>
                  ))}
              </div>
              {goals.hasNextPage && (
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={goals.isFetchingNextPage}
                  onClick={() => void goals.fetchNextPage()}
                >
                  加载更早的阶段
                </Button>
              )}
            </>
          )}
        </Tabs.Content>
      </Tabs.Root>
      {editing && (
        <StudentMeasurementSheet
          key={editing === "new" ? metric : editing.id}
          studentId={me.id}
          metric={metric}
          item={editing === "new" ? undefined : editing}
          close={() => setEditing(undefined)}
          saved={savedMeasurement}
          reload={async () => {
            const result = await measurements.refetch();
            return result.data?.pages
              .flatMap((p) => p.items)
              .find(
                (i) =>
                  i.id ===
                  (editing && editing !== "new" ? editing.id : undefined),
              );
          }}
        />
      )}
      {goalEditing !== undefined && (
        <StudentGoalSheet
          studentId={me.id}
          current={goalEditing}
          close={() => setGoalEditing(undefined)}
          saved={savedGoal}
          reload={async () => {
            const result = await goals.refetch();
            return result.error ? undefined : result.data?.pages[0].current;
          }}
        />
      )}
    </div>
  );
}
