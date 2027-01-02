import { Flame } from "lucide-react";
import type { ReactNode } from "react";
import { Progress } from "../../preview/ui/progress";
import type { Nutrients } from "../meals/types";
export const nutrientNumber = (
  value: number | null | undefined,
  energy = false,
) =>
  value == null
    ? "—"
    : value.toLocaleString("zh-CN", { maximumFractionDigits: energy ? 0 : 1 });
export function NutritionSummary({
  actual,
  targets,
  action,
}: {
  actual?: Nutrients | null;
  targets?: Nutrients | null;
  action?: ReactNode;
}) {
  return (
    <>
      <div className="student-energy">
        <div className="student-energy-icon">
          <Flame size={27} />
        </div>
        <div>
          <span>已记录能量</span>
          <p>
            <strong>{nutrientNumber(actual?.energyKcal, true)}</strong>
            <small> / {nutrientNumber(targets?.energyKcal, true)} kcal</small>
          </p>
        </div>
        {action}
      </div>
      <NutrientBar
        label="能量"
        value={actual?.energyKcal}
        target={targets?.energyKcal}
        unit="kcal"
      />
      <div className="student-macros">
        {(
          [
            ["proteinG", "蛋白质"],
            ["carbohydrateG", "碳水"],
            ["fatG", "脂肪"],
          ] as const
        ).map(([key, label]) => (
          <NutrientBar
            key={key}
            label={label}
            value={actual?.[key]}
            target={targets?.[key]}
            unit="g"
          />
        ))}
      </div>
    </>
  );
}
function NutrientBar({
  label,
  value,
  target,
  unit,
}: {
  label: string;
  value?: number | null;
  target?: number | null;
  unit: string;
}) {
  return (
    <div className="student-nutrient">
      <div>
        <span>{label}</span>
        <small>
          {nutrientNumber(value, unit === "kcal")}
          {target != null
            ? ` / ${nutrientNumber(target, unit === "kcal")}`
            : ""}{" "}
          {unit}
        </small>
      </div>
      <Progress
        aria-label={`${label}已记录${nutrientNumber(value)}，目标${nutrientNumber(target)}${unit}`}
        value={
          value != null && target && target > 0
            ? Math.min(100, (value / target) * 100)
            : 0
        }
      />
    </div>
  );
}
