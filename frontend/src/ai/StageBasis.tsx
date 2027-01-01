import { lazy, Suspense } from "react";
import {
  CalendarDays,
  Dumbbell,
  Utensils,
  CheckCheck,
  Target,
  Info,
  Flame,
  Dna,
  Droplet,
  Wheat,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../preview/ui/card";
import { Progress } from "../../preview/ui/progress";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "../../preview/ui/popover";
import { Button } from "../../preview/ui/button";
import type { components } from "../api.generated";
import { nutrientLabels, formatted } from "../plans/nutrition-types";
import { completenessLabels } from "../progress/labels";
const CompletionRing = lazy(() =>
  import("../coach/charts/CompletionRing").then((m) => ({
    default: m.CompletionRing,
  })),
);
export const basisLabels = {
  period: "统计时段",
  samples: "有效样本",
  missing: "缺失与口径",
  goals: "阶段目标",
  training: "训练统计",
  nutrition: "营养统计",
};
const nutrientIcons = {
  energyKcal: Flame,
  proteinG: Dna,
  fatG: Droplet,
  carbohydrateG: Wheat,
};

export function StageBasis({
  payload,
}: {
  payload: components["schemas"]["StagePayload"];
}) {
  const { progress, samples, missing, goals } = payload;
  const { period } = progress;
  const training = progress.training.ended;
  const nutrition = progress.nutrition.ended;
  return (
    <section className="stage-basis" aria-label="本次复盘依据">
      <header className="stage-basis-heading" id="stage-basis-period">
        <h3>
          <CalendarDays size={16} aria-hidden="true" />
          复盘依据
        </h3>
        <span>
          {period.start} — {period.end}
        </span>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="查看统计口径">
              <Info aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="desk stage-method-popover w-80"
            align="end"
          >
            <strong>历史统计截至 {period.endedThrough}</strong>
            <p>
              今日记录单列，不纳入历史完成率。营养达标以记录齐全且有正目标的日期为有效样本。
            </p>
            <p>{missing.note}</p>
          </PopoverContent>
        </Popover>
      </header>
      <div
        id="stage-basis-samples"
        className="stage-samples"
        aria-label={
          samples.includesToday ? "有效样本（含今天）" : "有效样本（不含今天）"
        }
      >
        <span>
          <Dumbbell size={16} aria-hidden="true" />
          <strong>{samples.trainingDaysWithValidSets}</strong>天有效训练
        </span>
        <span>
          <Utensils size={16} aria-hidden="true" />
          <strong>{samples.nutritionDaysWithActual}</strong>天饮食实绩
        </span>
        <span>
          <CheckCheck size={16} aria-hidden="true" />
          <strong>{samples.completeNutritionDays}</strong>天饮食齐全
        </span>
        <small>{samples.includesToday ? "含今日" : "不含今日"}</small>
      </div>
      <div className="stage-basis-grid">
        <Card
          className="stage-stat-card gap-3 py-3 shadow-none"
          id="stage-basis-training"
        >
          <CardHeader className="flex items-center justify-between px-4">
            <CardTitle
              className="flex items-center gap-2 text-sm font-medium"
              role="heading"
              aria-level={4}
            >
              <Dumbbell size={16} aria-hidden="true" />
              训练完成
            </CardTitle>
            <small>截至 {period.endedThrough.slice(5)}</small>
          </CardHeader>
          <CardContent className="px-4">
            <div className="stage-stat-main">
              <div>
                <strong>
                  {training.plan.scheduled ? training.plan.completed : "—"}
                  <small>
                    {training.plan.scheduled
                      ? " / " + training.plan.scheduled + " 次"
                      : ""}
                  </small>
                </strong>
                <span>
                  {training.plan.scheduled
                    ? "计划训练完成"
                    : "本时段无计划训练"}
                </span>
              </div>
              <Suspense
                fallback={<Skeleton className="size-16 rounded-full" />}
              >
                <CompletionRing
                  size={64}
                  value={training.plan.completionRate}
                  label="历史训练完成率"
                />
              </Suspense>
            </div>
            <div className="stage-stat-facts">
              <span>{training.actual.savedSets} 有效组</span>
              <span>{formatted(training.actual.volumeKg)} kg 负重容量</span>
              {training.plan.partial > 0 && (
                <span>部分 {training.plan.partial}</span>
              )}
              {training.plan.missed > 0 && (
                <span>漏练 {training.plan.missed}</span>
              )}
              {training.plan.skipped > 0 && (
                <span>跳过 {training.plan.skipped}</span>
              )}
              {training.plan.unfinished > 0 && (
                <span>未结束 {training.plan.unfinished}</span>
              )}
            </div>
            <details className="stage-small-details">
              <summary>更多训练数据</summary>
              <p>
                {training.actual.workoutCount} 次有效训练 ·{" "}
                {training.actual.activeDays} 天
              </p>
              {training.actual.bodyweightReps > 0 && (
                <p>徒手 {training.actual.bodyweightReps} 次</p>
              )}
              {training.actual.timedSeconds > 0 && (
                <p>计时 {training.actual.timedSeconds} 秒</p>
              )}
            </details>
          </CardContent>
        </Card>
        <Card
          className="stage-stat-card gap-3 py-3 shadow-none"
          id="stage-basis-nutrition"
        >
          <CardHeader className="flex items-center justify-between px-4">
            <CardTitle
              className="flex items-center gap-2 text-sm font-medium"
              role="heading"
              aria-level={4}
            >
              <Utensils size={16} aria-hidden="true" />
              饮食记录
            </CardTitle>
            <small>截至 {period.endedThrough.slice(5)}</small>
          </CardHeader>
          <CardContent className="px-4">
            <div className="stage-stat-main">
              <div>
                <strong>
                  {nutrition.recordCompleteness.completeDays}
                  <small>
                    {" "}
                    / {nutrition.recordCompleteness.scheduledDays} 天
                  </small>
                </strong>
                <span>
                  {nutrition.recordCompleteness.scheduledDays
                    ? "已确认齐全"
                    : "本时段无营养安排"}
                </span>
              </div>
              <Suspense
                fallback={<Skeleton className="size-16 rounded-full" />}
              >
                <CompletionRing
                  size={64}
                  value={nutrition.recordCompleteness.rate}
                  label="历史饮食记录齐全率"
                />
              </Suspense>
            </div>
            <div className="stage-stat-facts">
              {nutrition.recordCompleteness.missingDays > 0 && (
                <span>
                  未记录 {nutrition.recordCompleteness.missingDays} 天
                </span>
              )}
              {nutrition.recordCompleteness.partialDays > 0 && (
                <span>部分 {nutrition.recordCompleteness.partialDays} 天</span>
              )}
              {nutrition.recordCompleteness.unconfirmedDays > 0 && (
                <span>
                  待确认 {nutrition.recordCompleteness.unconfirmedDays} 天
                </span>
              )}
            </div>
          </CardContent>
        </Card>
        <Card className="stage-stat-card stage-nutrients gap-3 py-3 shadow-none">
          <CardHeader className="flex items-center justify-between px-4">
            <CardTitle
              className="flex items-center gap-2 text-sm font-medium"
              role="heading"
              aria-level={4}
            >
              <Flame size={16} aria-hidden="true" />
              营养达标
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            {Object.entries(nutrientLabels).map(([key, label]) => {
              const metric = nutrition.nutrients[key];
              const Icon = nutrientIcons[key as keyof typeof nutrientIcons];
              return (
                <div className="stage-nutrient-row" key={key}>
                  <span>
                    <Icon size={15} aria-hidden="true" />
                    {label.replace(/（.*）/, "")}
                  </span>
                  <div>
                    {metric.rate == null ? (
                      <span className="stage-no-samples">暂无有效样本</span>
                    ) : (
                      <Progress
                        value={Math.min(100, Math.max(0, metric.rate))}
                        className="h-1.5"
                        aria-label={label + "历史达标率"}
                      />
                    )}
                  </div>
                  <strong>
                    {metric.rate == null ? "—" : formatted(metric.rate) + "%"}
                  </strong>
                  <small>
                    {metric.inRangeDays}/{metric.eligibleDays} 天
                  </small>
                </div>
              );
            })}
            <span className="stage-card-caption">各指标分别按有效天数计算</span>
          </CardContent>
        </Card>
        <Card
          className="stage-stat-card gap-3 py-3 shadow-none"
          id="stage-basis-goals"
        >
          <CardHeader className="flex items-center justify-between px-4">
            <CardTitle
              className="flex items-center gap-2 text-sm font-medium"
              role="heading"
              aria-level={4}
            >
              <Target size={16} aria-hidden="true" />
              阶段目标
            </CardTitle>
          </CardHeader>
          <CardContent className="stage-goal-list px-4">
            {goals.length ? (
              goals.map((goal, i) => (
                <div key={i}>
                  <strong>{goal.primaryGoal}</strong>
                  <div className="stage-goal-weight">
                    <span>
                      基线 <b>{goal.baselineKg ?? "—"}</b>
                      {goal.baselineKg == null ? "" : " kg"}
                    </span>
                    <span aria-hidden="true">→</span>
                    <span>
                      目标 <b>{goal.targetWeightKg ?? "—"}</b>
                      {goal.targetWeightKg == null ? "" : " kg"}
                    </span>
                  </div>
                  <small>
                    {goal.startsOn} 起
                    {goal.deadline ? " · " + goal.deadline + " 截止" : ""}
                    {goal.endedAt ? " · 已结束" : ""}
                  </small>
                </div>
              ))
            ) : (
              <span className="stage-no-samples">本时段暂无阶段目标</span>
            )}
          </CardContent>
        </Card>
      </div>
      <section
        className="stage-today-strip"
        aria-label="今日记录（不纳入历史比率）"
      >
        <strong>今日 · {period.end.slice(5)}</strong>
        <span>
          <Dumbbell size={15} aria-hidden="true" />
          {progress.training.today.plan.completed}/
          {progress.training.today.plan.scheduled} 次 ·{" "}
          {progress.training.today.actual.savedSets} 有效组
        </span>
        <span>
          <Utensils size={15} aria-hidden="true" />
          {completenessLabels[progress.nutrition.today.completeness]}
        </span>
      </section>
      <details className="stage-method-details" id="stage-basis-missing">
        <summary>
          <Info size={14} aria-hidden="true" />
          查看缺失日期与详细依据
        </summary>
        <p>{missing.note}</p>
        <p>
          无有效训练组：
          {missing.trainingDaysWithoutValidSets.join("、") || "无"}
        </p>
        <p>
          无饮食实绩：{missing.nutritionDaysWithoutActual.join("、") || "无"}
        </p>
        {missing.goalUnavailable && <p>本时段没有可用阶段目标</p>}
        {Object.entries(nutrientLabels)
          .filter(([key]) => nutrition.nutrients[key].zeroTargetDays > 0)
          .map(([key, label]) => (
            <p key={key}>
              {label}：{nutrition.nutrients[key].zeroTargetDays}{" "}
              天目标为零，未计入达标率
            </p>
          ))}
        <details>
          <summary>原始输入数据（JSON）</summary>
          <pre>{JSON.stringify(payload, null, 2)}</pre>
        </details>
      </details>
    </section>
  );
}
