import type { components } from "../api.generated";
import { foodStates, formatted, nutrientLabels } from "./nutrition-types";
export function NutritionSummary({
  summary,
}: {
  summary: components["schemas"]["NutritionSummary"];
}) {
  return (
    <article>
      <h3>{summary.day ?? "未选择日期"} · 营养总量</h3>
      <strong>
        {summary.planned
          ? `计划 ${formatted(summary.planned.energyKcal, true)} kcal`
          : "计划总量尚不完整"}
      </strong>
      <div className="planned-nutrients">
        {(Object.keys(nutrientLabels) as (keyof typeof nutrientLabels)[]).map(
          (key) => (
            <p key={key}>
              {nutrientLabels[key]}：目标{" "}
              {formatted(summary.targets[key], key === "energyKcal")} · 计划{" "}
              {formatted(summary.planned?.[key], key === "energyKcal")} · 差异{" "}
              {formatted(summary.difference[key], key === "energyKcal")}
            </p>
          ),
        )}
      </div>
      <ul>
        {summary.meals.map((meal) => (
          <li key={meal.id}>
            {meal.name || "未命名餐次"}：
            {meal.planned
              ? `${formatted(meal.planned.energyKcal, true)} kcal`
              : "食物或克数未齐"}
          </li>
        ))}
      </ul>
    </article>
  );
}
export function NutritionDayDetails({
  day,
}: {
  day: components["schemas"]["NutritionDayView"];
}) {
  return (
    <section>
      <h3>营养安排</h3>
      <p>
        目标 {formatted(day.targets.energyKcal, true)} kcal · 安排{" "}
        {formatted(day.planned.energyKcal, true)} kcal
      </p>
      <p>
        每日蛋白质目标 {formatted(day.targets.proteinG)} g，脂肪{" "}
        {formatted(day.targets.fatG)} g，碳水{" "}
        {formatted(day.targets.carbohydrateG)} g。
      </p>
      {day.meals.map((meal) => (
        <article key={meal.id}>
          <h3>{meal.name}</h3>
          <p>
            本餐计划：{formatted(meal.planned.energyKcal, true)} kcal，蛋白质{" "}
            {formatted(meal.planned.proteinG)} g，脂肪{" "}
            {formatted(meal.planned.fatG)} g，碳水{" "}
            {formatted(meal.planned.carbohydrateG)} g。
          </p>
          <ul>
            {meal.items.map((item) => (
              <li key={item.id}>
                {item.name}（{foodStates[item.state]}）· {item.grams} g ·{" "}
                {formatted(item.planned.energyKcal, true)} kcal
              </li>
            ))}
          </ul>
        </article>
      ))}
      <p>计划量不会自动计入实际摄入。</p>
    </section>
  );
}
