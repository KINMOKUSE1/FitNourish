import { measuredDay, metricNumber } from "./body-display";
import { lazy, Suspense, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import {
  Activity,
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Dumbbell,
  Flame,
  Scale,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Progress } from "../../preview/ui/progress";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { CompletionRing } from "../coach/charts/CompletionRing";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { progressQuery, type WindowDays } from "../progress/queries";
import { completenessLabels } from "../progress/labels";
import { goalsQuery } from "../private-queries";
import { useMyProfile } from "../profiles/useMyProfile";
import { StudentGoalCard } from "./StudentGoalCard";
import { NutritionSummary, nutrientNumber as n } from "./NutritionSummary";
import { shortDay } from "./plan-display";
const Chart = lazy(() => import("../progress/Chart"));
export function StudentProgress() {
  const me = useLoaderData<Identity>(),
    [params, setParams] = useSearchParams();
  const days: WindowDays = params.get("days") === "30" ? 30 : 7;
  const query = useQuery({
    ...progressQuery(me.id, me.id, days),
    refetchOnMount: false,
  });
  const goals = useInfiniteQuery(goalsQuery(me.id, me.id));
  const profile = useMyProfile(me);
  useRefreshOnFocus(query.refetch);
  useRefreshOnFocus(goals.refetch);
  const data = !isAccessFailure(query.error) ? query.data : undefined;
  const [selected, setSelected] = useState<string>();
  const [detailCount, setDetailCount] = useState(7);
  const volume = useMemo(
    () =>
      data?.training.daily.map((d) => ({
        day: d.day,
        actual: d.actual.weightedReps > 0 ? d.actual.volumeKg : null,
      })) ?? [],
    [data],
  );
  const energy = useMemo(
    () =>
      data?.nutrition.daily.map((d) => ({
        day: d.day,
        actual: d.actual?.energyKcal ?? null,
        target: d.targets?.energyKcal ?? null,
      })) ?? [],
    [data],
  );
  const daily = data?.training.daily.find((d) => d.day === selected),
    intake = data?.nutrition.daily.find((d) => d.day === selected);
  const total = data
    ? {
        count:
          data.training.ended.actual.workoutCount +
          data.training.today.actual.workoutCount,
        sets:
          data.training.ended.actual.savedSets +
          data.training.today.actual.savedSets,
        days:
          data.training.ended.actual.activeDays +
          data.training.today.actual.activeDays,
      }
    : undefined;
  const goalPage = !isAccessFailure(goals.error)
    ? goals.data?.pages[0]
    : undefined;
  const latest = !isAccessFailure(profile.error)
    ? profile.data?.latestMeasurements
    : undefined;
  return (
    <div className="student-progress-page">
      <div className="student-section-line student-mobile-title">
        <h1>我的进度</h1>
        <div className="student-period-buttons">
          {([7, 30] as const).map((d) => (
            <Button
              key={d}
              variant="ghost"
              size="sm"
              aria-pressed={days === d}
              onClick={() => {
                setDetailCount(7);
                setSelected(undefined);
                setParams({ days: String(d) });
              }}
            >
              近{d}天
            </Button>
          ))}
        </div>
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载进度
        </Button>
      )}
      {query.isPending && <Skeleton className="h-48 w-full rounded-2xl" />}
      {data && (
        <>
          <p className="student-period-label">
            <CalendarDays size={13} />
            {data.period.start} — {data.period.end}
          </p>
          <section className="student-progress-hero">
            <div>
              <span>
                <Activity size={16} />
                保持自己的节奏
              </span>
              <h2>
                {total?.count}
                <small> 次训练</small>
              </h2>
              <p>
                {total?.days} 天有训练记录 · {total?.sets} 个有效组
              </p>
            </div>
            <CompletionRing
              size={83}
              value={data.training.ended.plan.completionRate}
              label="历史计划完整训练比例"
            />
            <div className="student-progress-hero-foot">
              <span>
                计划完成 {data.training.ended.plan.completed}/
                {data.training.ended.plan.scheduled} 次
              </span>
              <span>截至 {shortDay(data.period.endedThrough)}</span>
            </div>
          </section>
          <div className="student-progress-today">
            <span className="student-today-label">今天单列</span>
            <Link to={`/student/calendar?day=${data.period.end}`}>
              <Dumbbell size={17} />
              <span>
                {data.training.today.actual.savedSets > 0
                  ? `已记 ${data.training.today.actual.savedSets} 组`
                  : data.training.today.plan.scheduled
                    ? "有训练安排"
                    : "休息或自主训练"}
              </span>
              <ChevronRight size={15} />
            </Link>
            <Link to={`/student/nutrition?day=${data.period.end}`}>
              <Utensils size={17} />
              <span>
                {data.nutrition.today.actual
                  ? `已记 ${n(data.nutrition.today.actual.energyKcal, true)} kcal`
                  : completenessLabels[data.nutrition.today.completeness]}
              </span>
              <ChevronRight size={15} />
            </Link>
          </div>
          <section className="student-progress-panel">
            <div className="student-section-line">
              <h2>
                <Dumbbell size={18} />
                训练趋势
              </h2>
              <span className="student-muted-caption">负重容量 · kg</span>
            </div>
            <Suspense fallback={<Skeleton className="h-44 w-full" />}>
              <Chart
                points={volume}
                label="每日实际负重容量"
                unit="kg"
                kind="bar"
                height={185}
              />
            </Suspense>
            <Link className="student-panel-link" to="/student/workouts">
              查看训练记录
              <ChevronRight size={16} />
            </Link>
          </section>
          <section className="student-progress-panel">
            <div className="student-section-line">
              <h2>
                <Flame size={18} />
                饮食与营养
              </h2>
              <span className="student-muted-caption">能量 · kcal</span>
            </div>
            <Suspense fallback={<Skeleton className="h-44 w-full" />}>
              <Chart
                points={energy}
                label="每日摄入与目标"
                unit="kcal"
                height={195}
              />
            </Suspense>
            <div className="student-progress-completeness">
              <div>
                <strong>
                  {data.nutrition.ended.recordCompleteness.completeDays}
                  <small>
                    /{data.nutrition.ended.recordCompleteness.scheduledDays} 天
                  </small>
                </strong>
                <span>
                  饮食已记全 · 截至{shortDay(data.period.endedThrough)}
                </span>
              </div>
              <Check size={21} />
            </div>
            <div className="student-progress-nutrients">
              {(
                [
                  ["energyKcal", "能量"],
                  ["proteinG", "蛋白质"],
                  ["fatG", "脂肪"],
                  ["carbohydrateG", "碳水"],
                ] as const
              ).map(([key, label]) => {
                const rate = data.nutrition.ended.nutrients[key];
                return (
                  <div key={key}>
                    <span>{label}</span>
                    <Progress
                      value={rate?.rate ?? 0}
                      aria-label={`${label}达标比例${rate?.rate == null ? "，暂无可评估记录" : ""}`}
                      className="h-1.5"
                    />
                    <strong>
                      {rate?.rate == null ? "—" : `${n(rate.rate)}%`}
                    </strong>
                    <small>
                      {rate ? `${rate.inRangeDays}/${rate.eligibleDays}天` : ""}
                    </small>
                  </div>
                );
              })}
            </div>
            <p className="student-card-footnote">
              达标比例只计算已记全且有目标的日期
            </p>
            <Link
              className="student-panel-link"
              to={`/student/nutrition?day=${data.period.end}`}
            >
              打开饮食日志
              <ChevronRight size={16} />
            </Link>
          </section>
        </>
      )}
      {goalPage && (
        <StudentGoalCard
          page={goalPage}
          compact
          to={`/student/body?tab=goals&days=${days}`}
        />
      )}
      <ErrorNotice error={goals.error} />
      {goals.error && (
        <Button variant="outline" onClick={() => void goals.refetch()}>
          重新加载目标
        </Button>
      )}
      <section>
        <div className="student-section-line">
          <h2>
            <Scale size={18} />
            身体变化
          </h2>
          <Link to={`/student/body?days=${days}`}>
            体测与目标
            <ChevronRight size={15} />
          </Link>
        </div>
        <ErrorNotice error={profile.error} />
        <div className="student-body-shortcuts">
          {(
            [
              ["weight_kg", "体重", "kg"],
              ["body_fat_percent", "体脂率", "%"],
              ["waist_cm", "腰围", "cm"],
            ] as const
          ).map(([metric, label, unit]) => (
            <Link
              key={metric}
              to={`/student/body?metric=${metric}&days=${days}`}
            >
              <span>{label}</span>
              <strong>
                {metricNumber(latest?.[metric]?.value)}
                <small>{latest?.[metric] ? unit : ""}</small>
              </strong>
              <span>
                {latest?.[metric]
                  ? shortDay(measuredDay(latest[metric].measuredAt))
                  : "记录一次"}
              </span>
            </Link>
          ))}
        </div>
        <Link
          className="student-photo-shortcut"
          to={`/student/photos?days=${days}`}
        >
          <span>
            <Camera size={25} />
          </span>
          <div>
            <strong>照片里的变化</strong>
            <p>同角度对比，看看这一段的自己</p>
          </div>
          <ChevronRight size={19} />
        </Link>
      </section>
      {data && (
        <section>
          <div className="student-section-line">
            <h2>每日回顾</h2>
            <span className="student-muted-caption">
              {Math.min(detailCount, data.training.daily.length)}/
              {data.training.daily.length}天
            </span>
          </div>
          <div className="student-progress-days">
            {[...data.training.daily]
              .reverse()
              .slice(0, detailCount)
              .map((day) => {
                const food = data.nutrition.daily.find(
                  (d) => d.day === day.day,
                );
                return (
                  <button
                    type="button"
                    key={day.day}
                    onClick={() => setSelected(day.day)}
                  >
                    <div>
                      <strong>{shortDay(day.day)}</strong>
                      <span>{day.day === data.period.end ? "今天" : ""}</span>
                    </div>
                    <span>
                      <Dumbbell size={14} />
                      {day.actual.savedSets
                        ? `${day.actual.savedSets}组`
                        : day.plan.scheduled
                          ? "待回顾"
                          : "休息"}
                    </span>
                    <span>
                      <Utensils size={14} />
                      {food ? completenessLabels[food.completeness] : "—"}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                );
              })}
          </div>
          {detailCount < data.training.daily.length && (
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => setDetailCount((c) => c + 7)}
            >
              更早的日期
            </Button>
          )}
        </section>
      )}
      <Sheet
        open={!!daily}
        onOpenChange={(open) => {
          if (!open) setSelected(undefined);
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[90dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>
              {selected ? shortDay(selected) : ""} · 当天回顾
            </SheetTitle>
            <SheetDescription>训练与饮食记录</SheetDescription>
          </SheetHeader>
          {daily && (
            <div className="student-review-day">
              <div className="student-section-line">
                <h2>
                  <Dumbbell size={18} />
                  训练
                </h2>
                <Link to={`/student/calendar?day=${daily.day}`}>
                  查看记录
                  <ChevronRight size={16} />
                </Link>
              </div>
              <div className="student-review-stats">
                <div>
                  <strong>{daily.actual.savedSets}</strong>
                  <span>有效组</span>
                </div>
                <div>
                  <strong>{n(daily.actual.volumeKg)}</strong>
                  <span>负重容量 kg</span>
                </div>
                <div>
                  <strong>
                    {daily.plan.completed}/{daily.plan.scheduled}
                  </strong>
                  <span>计划完整完成</span>
                </div>
              </div>
              {intake && (
                <>
                  <div className="student-section-line">
                    <h2>
                      <Utensils size={18} />
                      饮食
                    </h2>
                    <Link to={`/student/nutrition?day=${intake.day}`}>
                      饮食日志
                      <ChevronRight size={16} />
                    </Link>
                  </div>
                  <p className="student-muted-caption">
                    {completenessLabels[intake.completeness]}
                  </p>
                  <NutritionSummary
                    actual={intake.actual}
                    targets={intake.targets}
                  />
                </>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
