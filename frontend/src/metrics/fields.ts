import type { components } from "../api.generated";
export type Measurement = components["schemas"]["MeasurementRecord"];
export type Goal = components["schemas"]["GoalView"];
export type Metric = Measurement["metric"];
export const metrics: Record<Metric, string> = {
  weight_kg: "体重（kg）",
  body_fat_percent: "体脂率（%）",
  waist_cm: "腰围（cm）",
  hip_cm: "臀围（cm）",
  chest_cm: "胸围（cm）",
};
export function localTime(iso = new Date().toISOString()) {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19);
}
export function businessDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
