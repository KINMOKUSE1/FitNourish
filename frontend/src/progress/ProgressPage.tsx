import {CoachProgress} from "../coach/Progress";
import { lazy, Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
  const query = useQuery({
    ...progressQuery(me.id, studentId, days, relationshipId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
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
  const suffix = relationshipId ? `?relationshipId=${relationshipId}` : "";
  const path = (page: string) =>
    me.role === "student"
      ? `/student/${page}`
      : `/coach/students/${studentId}/${page}${suffix}`;
  if(String(me.role)==="coach") return <CoachProgress key={studentId+days+(relationshipId||"")} data={isAccessFailure(query.error)?undefined:data} error={query.error} studentId={studentId} relationshipId={relationshipId} days={days} onDays={d=>{const next=new URLSearchParams(params);next.set("days",String(d));setParams(next)}} reload={()=>{void query.refetch()}}/>;
  return (
    <section className="card home">
      <h1>训练与营养进度</h1>
      {me.role === "student" && (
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
      )}
      <label htmlFor="progress-window">统计区间</label>
      <select
        id="progress-window"
        value={days}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          next.set("days", event.target.value);
          setParams(next);
        }}
      >
        <option value="7">最近7日</option>
        <option value="30">最近30日</option>
      </select>
      <Button onClick={() => void query.refetch()}>刷新进度</Button>
      <ErrorNotice error={query.error} />
      {query.isFetching && <p role="status">正在更新进度…</p>}
      {!isAccessFailure(query.error) && data && (
        <>
          <h2>近 {data.period.days} 日（今天单列）</h2>
          <p>
            {data.period.start}—{data.period.end}，按北京时间。历史比率统计到{" "}
            {data.period.endedThrough}。
          </p>
          <div className="split">
            <section className="panel" aria-label="历史训练完成情况">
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
            <section className="panel" aria-label="历史营养比较">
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
              <p>
                达标按完整记录及正目标计算，含90%与110%边界；按未舍入实际值判断。记录齐全需明确确认，修改后重新核对。自主记录计入实际，不抵计划任务。
              </p>
            </section>
          </div>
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
          <Button onClick={() => setCharts((value) => !value)}>
            {charts ? "收起趋势图" : "查看趋势图"}
          </Button>
          {charts && (
            <Suspense fallback={<p role="status">正在载入趋势图…</p>}>
              <div className="split">
                <section className="panel">
                  <h2>实际负重容量</h2>
                  <Chart
                    points={trainingPoints}
                    label="每日实际负重容量"
                    unit="kg"
                  />
                </section>
                <section className="panel">
                  <h2>能量实际与目标</h2>
                  <Chart
                    points={nutritionPoints}
                    label="每日能量实际与目标"
                    unit="kcal"
                  />
                </section>
              </div>
              <p>没有有效负重组或未记录饮食的日期留空，明确未进食才计零。</p>
            </Suspense>
          )}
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
                <details key={training.day}>
                  <summary>
                    {training.day} · 训练完整 {training.plan.completed}/
                    {training.plan.scheduled} · 饮食
                    {completeness[nutrition.completeness]}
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
                  {me.role === "coach" && (
                    <Link
                      to={
                        path("nutrition") +
                        (relationshipId ? "&" : "?") +
                        "day=" +
                        training.day
                      }
                    >
                      核对当天饮食 →
                    </Link>
                  )}
                  {Object.entries(nutrientLabels).map(([key, label]) => {
                    const item = nutrition.nutrients[key];
                    return (
                      <p key={key}>
                        {label} · 目标{" "}
                        {formatted(item.target, key === "energyKcal")} · 已记录{" "}
                        {formatted(item.actual, key === "energyKcal")} · 差值{" "}
                        {formatted(item.difference, key === "energyKcal")} ·{" "}
                        {item.inRange == null
                          ? "不计达标率"
                          : item.inRange
                            ? "达标"
                            : "未达标"}
                      </p>
                    );
                  })}
                </details>
              );
            })}
          </section>
        </>
      )}
    </section>
  );
}
