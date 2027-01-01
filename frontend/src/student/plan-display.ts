import type { components } from "../api.generated";
import type { Version } from "../plans/types";
import { businessToday } from "../business-time";
export function localDate(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}
export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function requestedDay(value: string | null) {
  return value &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    dateKey(localDate(value)) === value
    ? value
    : businessToday();
}
export function shortDay(day: string) {
  return `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`;
}
export function planState(
  plan: Pick<Version, "effectiveFrom" | "effectiveTo">,
) {
  const today = businessToday();
  return !plan.effectiveFrom || !plan.effectiveTo
    ? "已停止"
    : plan.effectiveTo < today
      ? "历史计划"
      : plan.effectiveFrom > today
        ? "即将开始"
        : "进行中";
}

type Target = components["schemas"]["PrescribedSetView"];
export const targetText = (s: Target) =>
  s.seconds != null
    ? `${s.seconds} 秒`
    : `${s.kg != null ? `${s.kg} kg × ` : ""}${s.reps ?? "—"} 次`;
export function uniformTargets(sets: Target[]) {
  const first = sets[0];
  return (
    !!first &&
    sets.every(
      (s) =>
        targetText(s) === targetText(first) &&
        s.restSeconds === first.restSeconds,
    )
  );
}
