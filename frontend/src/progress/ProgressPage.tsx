import { lazy, Suspense, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { goalsQuery } from "../private-queries";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { StagePanel } from "../ai/StagePanel";
import { formatted, nutrientLabels } from "../plans/nutrition-types";
import { progressQuery, type WindowDays } from "./queries";
const Chart = lazy(() => import("./Chart"));
type Actual = components["schemas"]["TrainingActualStats"];
import { completenessLabels as completeness } from "./labels";
function showRecentDays(element: HTMLDivElement | null) {
  if (element) element.scrollLeft = element.scrollWidth;
}
const kg = (value: number) =>
  value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
function ActualTraining({ actual, label }: { actual: Actual; label: string }) {
  return (
    <section aria-label={label}>
      <h3>{label}</h3>
      <p>
        有有效组的训练 {actual.workoutCount} 次 · {actual.activeDays} 天 ·{" "}
        {actual.savedSets} 组
      </p>
      <p>
        负重容量 {kg(actual.volumeKg)} kg · 负重 {actual.weightedReps} 次
      </p>
      <p>
        徒手 {actual.bodyweightReps} 次 · 计时 {actual.timedSeconds} 秒
      </p>
    </section>
  );
}
export function ProgressPage() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params, setParams] = useSearchParams();
  const days: WindowDays = params.get("days") === "30" ? 30 : 7;
  const relationshipId = params.get("relationshipId") ?? undefined;
  const goals = useInfiniteQuery({
    ...goalsQuery(me.id, studentId, relationshipId),
    enabled: me.role === "student" || !!relationshipId,
  });
  const stage = goals.error ? undefined : goals.data?.pages[0];
  const query = useQuery({
    ...progressQuery(me.id, studentId, days, relationshipId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  useRefreshOnFocus(goals.refetch, me.role === "student" || !!relationshipId);
  const [chosenDay, setDay] = useState<string>();
  const [charts, setCharts] = useState(false);
  const data = query.data;
  const trainingPoints = useMemo(
    () =>
      data?.training.daily.map((day) => ({
        day: day.day,
        actual: day.actual.weightedReps > 0 ? day.actual.volumeKg : null,
      })) ?? [],
    [data],
  );
  const nutritionPoints = useMemo(
    () =>
      data?.nutrition.daily.map((day) => ({
        day: day.day,
        actual: day.actual?.energyKcal ?? null,
        target: day.targets?.energyKcal ?? null,
      })) ?? [],
    [data],
  );
  const index = trainingPoints.findIndex((point) => point.day === chosenDay);
  const selected = index >= 0 ? index : trainingPoints.length - 1;
  const choose = (i?: number) =>
    setDay(i === undefined ? undefined : trainingPoints[i]?.day);
  const suffix = relationshipId ? `?relationshipId=${relationshipId}` : "";
  const path = (page: string) =>
    me.role === "student"
      ? `/student/${page}`
      : `/coach/students/${studentId}/${page}${suffix}`;
  return (
    <section className="card home analysis">
      <h1>训练与营养进度</h1>
      <div className="period">
        <label htmlFor="progress-window">统计区间</label>
        <select
          id="progress-window"
          value={days}
          onChange={(event) => {
            const next = new URLSearchParams(params);
            next.set("days", event.target.value);
            choose(undefined);
            setParams(next);
          }}
        >
          <option value="7">最近7日</option>
          <option value="30">最近30日</option>
        </select>
        <Button className="secondary" onClick={() => void query.refetch()}>
          刷新进度
        </Button>
      </div>
      <ErrorNotice error={query.error} />
      {query.isFetching && <p role="status">正在更新进度…</p>}
      {!isAccessFailure(query.error) && data && (
        <>
          <h2 className="period-label">近 {data.period.days} 日（今天单列）</h2>
          <p className="window-hint">
            {data.period.start} 至 {data.period.end} · 北京时间
            <br />
            完成率与齐全率统计至 {data.period.endedThrough}
          </p>
          {stage?.current && (
            <Link className="stage-goal" to={path("body")}>
              <div>
                <small>当前阶段 · {stage.current.startsOn} 起</small>
                <h3>{stage.current.primaryGoal}</h3>
              </div>
              <div>
                <small>最新体重</small>
                <b>{stage.summary.latestKg ?? "—"} kg</b>
              </div>
              <div aria-label="阶段体重变化">
                <small>较起点</small>
                <b>{stage.summary.actualChangeKg ?? "—"} kg</b>
              </div>
              <div>
                <small>目标</small>
                <b>{stage.summary.targetKg ?? "—"} kg</b>
              </div>
              <span>↗</span>
            </Link>
          )}
          <section className="stage-summary">
            <div>
              <small>训练完成率</small>
              <strong>
                {data.training.ended.plan.completionRate == null
                  ? "—"
                  : data.training.ended.plan.completionRate + "%"}
              </strong>
              <span>
                {data.training.ended.plan.completed} /{" "}
                {data.training.ended.plan.scheduled} 次
              </span>
            </div>
            <div>
              <small>饮食记录齐全率</small>
              <strong>
                {data.nutrition.ended.recordCompleteness.rate == null
                  ? "—"
                  : data.nutrition.ended.recordCompleteness.rate + "%"}
              </strong>
              <span>
                {data.nutrition.ended.recordCompleteness.completeDays} /{" "}
                {data.nutrition.ended.recordCompleteness.scheduledDays} 天
              </span>
            </div>
          </section>
          <Button
            className="secondary chart-switch"
            aria-expanded={charts}
            onClick={() => setCharts((value) => !value)}
          >
            {charts ? "收起趋势图" : "查看趋势图"}
            <ChevronDown aria-hidden="true" />
          </Button>
          {charts && (
            <Suspense fallback={<p role="status">正在载入趋势图…</p>}>
              <div className="graphs">
                <section>
                  <h2>实际负重容量</h2>
                  <Chart
                    selected={selected}
                    onSelect={choose}
                    points={trainingPoints}
                    label="每日实际负重容量"
                    unit="kg"
                  />
                </section>
                <section>
                  <h2>能量实际与目标</h2>
                  <Chart
                    selected={selected}
                    onSelect={choose}
                    points={nutritionPoints}
                    label="每日能量实际与目标"
                    unit="kcal"
                  />
                </section>
              </div>
              <p className="hint">
                拖动或用方向键对照同一天。空白表示无有效负重组或饮食未记，明确未进食计零。
              </p>
            </Suspense>
          )}

          <section className="timeline">
            <h2>逐日执行{days === 30 && <small>左右滚动查看 30 天</small>}</h2>
            <div
              className="timeline-scroll"
              key={data.period.end + days}
              ref={showRecentDays}
            >
              <div
                style={{
                  gridTemplateColumns:
                    days === 7
                      ? "repeat(7,minmax(0,1fr))"
                      : "repeat(30,minmax(46px,1fr))",
                }}
              >
                {data.training.daily.map((t, i) => {
                  const n = data.nutrition.daily[i],
                    value = n.completeness;
                  return (
                    <button
                      key={t.day}
                      data-current={selected === i}
                      aria-pressed={selected === i}
                      onClick={() => {
                        choose(i);
                        const detail = document.getElementById(
                          "detail-" + t.day,
                        ) as HTMLDetailsElement | null;
                        if (detail) {
                          detail.open = true;
                          detail.scrollIntoView?.({ block: "center" });
                          detail
                            .querySelector("summary")
                            ?.focus({ preventScroll: true });
                        }
                      }}
                    >
                      <small>{t.day.slice(5).replace("-", "/")}</small>
                      <b
                        className={
                          !t.plan.scheduled
                            ? "nil"
                            : t.plan.completed === t.plan.scheduled
                              ? "met"
                              : "gap-day"
                        }
                      >
                        {t.plan.scheduled
                          ? t.plan.partial
                            ? "部分"
                            : t.plan.missed
                              ? "漏练"
                              : t.plan.skipped
                                ? "跳过"
                                : t.plan.unfinished
                                  ? "未完"
                                  : t.plan.completed + "/" + t.plan.scheduled
                          : "—"}
                      </b>
                      <b
                        className={
                          value === "no_plan"
                            ? "nil"
                            : value === "complete"
                              ? "full"
                              : "gap-day"
                        }
                      >
                        {
                          {
                            complete: "齐全",
                            partial: "部分",
                            missing: "未记",
                            unconfirmed: "待确认",
                            no_plan: "—",
                          }[value]
                        }
                      </b>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="hint">
              上排为训练完整次数，下排为饮食记录状态。横线表示无安排，选日期看明细。
            </p>
          </section>
          <div className="review-grid">
            <section aria-label="历史训练完成情况">
              <h2>已结束日期的训练</h2>
              {data.training.ended.plan.completionRate == null ? (
                <p>已结束日期暂无训练安排。</p>
              ) : (
                <p>
                  完整训练 {data.training.ended.plan.completed}/
                  {data.training.ended.plan.scheduled} · 完成率{" "}
                  {data.training.ended.plan.completionRate}%
                </p>
              )}
              <p>
                部分 {data.training.ended.plan.partial} · 跳过{" "}
                {data.training.ended.plan.skipped} · 漏练{" "}
                {data.training.ended.plan.missed} · 未结束{" "}
                {data.training.ended.plan.unfinished}
              </p>
              <p>
                区间末尾连续完成 {data.training.ended.plan.streak}{" "}
                个应练日，休息日不打断。
              </p>
              <ActualTraining
                actual={data.training.ended.actual}
                label="历史实际训练"
              />
            </section>
            <section aria-label="历史营养比较">
              <h2>已结束日期的营养</h2>
              {data.nutrition.ended.recordCompleteness.scheduledDays === 0 ? (
                <p>已结束日期暂无营养安排。</p>
              ) : (
                <p>
                  记录齐全{" "}
                  {data.nutrition.ended.recordCompleteness.completeDays}/
                  {data.nutrition.ended.recordCompleteness.scheduledDays} ·{" "}
                  {data.nutrition.ended.recordCompleteness.rate}%
                </p>
              )}
              <p>
                未记录 {data.nutrition.ended.recordCompleteness.missingDays} 天
                · 部分 {data.nutrition.ended.recordCompleteness.partialDays} 天
                · 待确认{" "}
                {data.nutrition.ended.recordCompleteness.unconfirmedDays} 天
              </p>
              {Object.entries(nutrientLabels).map(([key, label]) => {
                const rate = data.nutrition.ended.nutrients[key];
                return (
                  <p key={key}>
                    {label}：
                    {rate.rate == null
                      ? "暂无可比较的完整记录"
                      : `达标 ${rate.inRangeDays}/${rate.eligibleDays} · ${rate.rate}%`}{" "}
                    · 零目标 {rate.zeroTargetDays} 天
                  </p>
                );
              })}
              <p className="hint">
                达标按完整记录及正目标计算，含90%与110%边界；按未舍入实际值判断。记录齐全需明确确认，修改后重新核对。自主记录计入实际，不抵计划任务。
              </p>
            </section>
          </div>
          <nav className="actions">
            <Link
              to={
                me.role === "student"
                  ? "/student"
                  : `/coach/students/${studentId}/profile${suffix}`
              }
            >
              返回{me.role === "student" ? "首页" : "学员档案"}
            </Link>
            <Link to={path("body")}>身体测量与阶段目标</Link>
            <Link to={path("photos")}>进度照片</Link>
            <Link to={path("workouts")}>训练历史</Link>
            <Link to={path("meals")}>饮食历史</Link>
          </nav>
          <section aria-label="今日情况">
            <h2>今天 · {data.period.end}</h2>
            <p>
              训练完整 {data.training.today.plan.completed}/
              {data.training.today.plan.scheduled} · 部分{" "}
              {data.training.today.plan.partial} · 跳过{" "}
              {data.training.today.plan.skipped} · 尚未完成{" "}
              {data.training.today.plan.unfinished}
            </p>
            <ActualTraining
              actual={data.training.today.actual}
              label="今日实际训练"
            />
            <p>饮食：{completeness[data.nutrition.today.completeness]}</p>
            <p>
              已记录能量：
              {data.nutrition.today.actual == null
                ? "未记录"
                : `${formatted(data.nutrition.today.actual.energyKcal, true)} kcal`}
            </p>
          </section>
          <section aria-label="每日明细">
            {me.role === "coach" && relationshipId && (
              <StagePanel
                key={`${studentId}:${relationshipId}:${days}`}
                studentId={studentId}
                relationshipId={relationshipId}
                days={days}
                unavailable={() => {
                  void query.refetch();
                }}
              />
            )}
            {me.role === "coach" && !relationshipId && (
              <p>
                <Link to={`/coach/students/${studentId}/profile`}>
                  从学员档案进入阶段复盘，核对当前指导关系
                </Link>
              </p>
            )}
            <h2>每日明细</h2>
            {data.training.daily.map((training, index) => {
              const nutrition = data.nutrition.daily[index];
              return (
                <details
                  id={"detail-" + training.day}
                  key={training.day}
                  onToggle={(event) => {
                    if (event.currentTarget.open) choose(index);
                  }}
                  open={index === selected && chosenDay === training.day}
                >
                  <summary>
                    {training.day} ·{" "}
                    {training.plan.scheduled
                      ? "训练完整 " +
                        training.plan.completed +
                        "/" +
                        training.plan.scheduled
                      : "无训练安排"}{" "}
                    ·{" "}
                    {nutrition.completeness === "no_plan"
                      ? "无饮食安排"
                      : "饮食" + completeness[nutrition.completeness]}
                  </summary>
                  <p>
                    部分 {training.plan.partial} · 跳过 {training.plan.skipped}{" "}
                    · 漏练 {training.plan.missed} · 未结束{" "}
                    {training.plan.unfinished}
                  </p>
                  <p>
                    负重容量 {kg(training.actual.volumeKg)} kg · 徒手{" "}
                    {training.actual.bodyweightReps} 次 · 计时{" "}
                    {training.actual.timedSeconds} 秒
                  </p>
                  {nutrition.completeness === "no_plan" && !nutrition.actual ? (
                    <p>当日没有饮食计划和实绩。</p>
                  ) : (
                    Object.entries(nutrientLabels).map(([key, label]) => {
                      const item = nutrition.nutrients[key];
                      return (
                        <p key={key}>
                          {label} · 目标{" "}
                          {formatted(item.target, key === "energyKcal")} ·
                          已记录 {formatted(item.actual, key === "energyKcal")}{" "}
                          · 差值{" "}
                          {formatted(item.difference, key === "energyKcal")} ·{" "}
                          {item.inRange == null
                            ? "不计达标率"
                            : item.inRange
                              ? "达标"
                              : "未达标"}
                        </p>
                      );
                    })
                  )}
                  <div className="actions">
                    <Link
                      to={
                        path("nutrition") +
                        (relationshipId && me.role === "coach" ? "&" : "?") +
                        "day=" +
                        training.day
                      }
                    >
                      当日饮食
                    </Link>
                    <Link to={path("workouts")}>查训练记录</Link>
                  </div>
                </details>
              );
            })}
          </section>
        </>
      )}
    </section>
  );
}
