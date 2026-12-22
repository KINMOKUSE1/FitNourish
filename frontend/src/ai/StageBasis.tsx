import type { components } from "../api.generated";
import { nutrientLabels } from "../plans/nutrition-types";
import { completenessLabels } from "../progress/labels";
export const basisLabels = {
  period: "统计时段",
  samples: "有效样本",
  missing: "缺失与口径",
  goals: "阶段目标",
  training: "训练统计",
  nutrition: "营养统计",
};

export function StageBasis({
  payload,
}: {
  payload: components["schemas"]["StagePayload"];
}) {
  const { progress, samples, missing, goals } = payload;
  const period = progress.period;
  const training = progress.training.ended;
  const nutrition = progress.nutrition.ended;
  return (
    <section aria-label="本次复盘依据">
      <h3>本次复盘依据（服务端统计）</h3>
      <p id="stage-basis-period">
        {period.start}—{period.end}，北京时间；历史比率截至{" "}
        {period.endedThrough}，今天单列。
      </p>
      <section id="stage-basis-samples" aria-label="有效样本">
        <h4>有效样本（含今天）</h4>
        <p>
          有效训练样本 {samples.trainingDaysWithValidSets} 天 · 有饮食实绩{" "}
          {samples.nutritionDaysWithActual} 天 · 饮食确认齐全{" "}
          {samples.completeNutritionDays} 天
        </p>
      </section>
      <section id="stage-basis-missing" aria-label="缺失与口径">
        <h4>缺失与口径</h4>
        <p>{missing.note}</p>
        <p>
          无有效训练组：
          {missing.trainingDaysWithoutValidSets.join("、") || "无"}
        </p>
        <p>
          无饮食实绩：{missing.nutritionDaysWithoutActual.join("、") || "无"}
        </p>
        {missing.goalUnavailable && <p>本时段没有可用的阶段目标。</p>}
      </section>
      <section id="stage-basis-goals" aria-label="复盘阶段目标">
        <h4>阶段目标</h4>
        {goals.map((goal, index) => (
          <p key={index}>
            {goal.startsOn}起 · {goal.primaryGoal} · 基线{" "}
            {goal.baselineKg ?? "未记录"} kg · 目标{" "}
            {goal.targetWeightKg ?? "无数值目标"} kg · 期限{" "}
            {goal.deadline ?? "未设定"}
            {goal.endedAt ? " · 已结束" : " · 当前阶段"}
          </p>
        ))}
      </section>
      <section id="stage-basis-training" aria-label="复盘训练统计">
        <h4>训练统计</h4>
        <p>
          历史完整 {training.plan.completed}/{training.plan.scheduled} · 完成率{" "}
          {training.plan.completionRate == null
            ? "暂无计划"
            : `${training.plan.completionRate}%`}{" "}
          · 部分 {training.plan.partial} · 跳过 {training.plan.skipped} · 漏练{" "}
          {training.plan.missed} · 未结束 {training.plan.unfinished}
        </p>
        <p>
          历史有效训练 {training.actual.workoutCount} 次 /{" "}
          {training.actual.activeDays} 天 / {training.actual.savedSets} 组 ·
          负重容量 {training.actual.volumeKg} kg · 徒手{" "}
          {training.actual.bodyweightReps} 次 · 计时{" "}
          {training.actual.timedSeconds} 秒
        </p>
        <p>
          今天完整 {progress.training.today.plan.completed}/
          {progress.training.today.plan.scheduled} · 有效组{" "}
          {progress.training.today.actual.savedSets}
        </p>
      </section>
      <section id="stage-basis-nutrition" aria-label="复盘营养统计">
        <h4>营养统计</h4>
        <p>
          历史记录齐全 {nutrition.recordCompleteness.completeDays}/
          {nutrition.recordCompleteness.scheduledDays} · 未记录{" "}
          {nutrition.recordCompleteness.missingDays} 天 · 部分{" "}
          {nutrition.recordCompleteness.partialDays} 天 · 待确认{" "}
          {nutrition.recordCompleteness.unconfirmedDays} 天
        </p>
        {Object.entries(nutrientLabels).map(([key, label]) => {
          const rate = nutrition.nutrients[key];
          return (
            <p key={key}>
              {label}：达标 {rate.inRangeDays}/{rate.eligibleDays} ·{" "}
              {rate.rate == null ? "暂无完整且有正目标的样本" : `${rate.rate}%`}{" "}
              · 零目标 {rate.zeroTargetDays} 天
            </p>
          );
        })}
        <p>
          今天饮食：{completenessLabels[progress.nutrition.today.completeness]}
          （不纳入历史比率）
        </p>
      </section>
      <details>
        <summary>核对实际发送的完整 JSON（含每日明细）</summary>
        <pre>{JSON.stringify(payload, null, 2)}</pre>
      </details>
    </section>
  );
}
