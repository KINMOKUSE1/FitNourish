import { addDays } from "./types";
import type { Draft, Version } from "./types";
type WindowDates = Pick<Version, "effectiveFrom" | "effectiveTo">;
export function statusOf(
  { effectiveFrom: start, effectiveTo: end }: WindowDates,
  today: string,
) {
  if (!start || !end) return "无生效期";
  if (end < today) return "已结束";
  return start > today ? "待生效" : "生效中";
}
export function overlapWith(
  draft: Pick<Draft, "startsOn" | "endsOn" | "kind">,
  versions: (WindowDates & Pick<Version, "kind">)[],
) {
  return versions.flatMap((v) => {
    if (
      v.kind !== draft.kind ||
      !draft.startsOn ||
      !draft.endsOn ||
      !v.effectiveFrom ||
      !v.effectiveTo
    )
      return [];
    const start =
      draft.startsOn > v.effectiveFrom ? draft.startsOn : v.effectiveFrom;
    const end = draft.endsOn < v.effectiveTo ? draft.endsOn : v.effectiveTo;
    return start <= end ? [{ start, end }] : [];
  });
}
// The API includes both boundary days. Convert to [start, end) for the plot.
export function visibleSpan(
  from: string,
  start?: string | null,
  end?: string | null,
) {
  if (!start || !end) return null;
  const offset = (day: string) =>
    (Date.parse(day) - Date.parse(from)) / 86400000;
  const a = Math.max(0, offset(start)),
    b = Math.min(14, offset(end) + 1);
  return b > a ? ([a, b] as const) : null;
}
export const shortDay = (date: string) => date.slice(5).replace("-", "/");
export function dateRange(
  start?: string | null,
  end?: string | null,
  year = false,
) {
  const full = year || start?.slice(0, 4) !== end?.slice(0, 4);
  const label = (d?: string | null) =>
    d ? (full ? d.replaceAll("-", ".") : shortDay(d)) : "待定";
  if (!start && !end) return "日期待定";
  return start === end ? label(start) : label(start) + " – " + label(end);
}
export const weekday = (day: string) =>
  "周" + "日一二三四五六"[new Date(day).getUTCDay()];
export function dose(
  sets: { kg?: number | null; reps?: number | null; seconds?: number | null }[],
) {
  let kg = 0,
    loaded = 0;
  for (const set of sets)
    if (set.kg != null && set.kg > 0 && set.reps != null) {
      kg += set.kg * set.reps;
      loaded++;
    }
  return { kg, loaded };
}
export function distance(a: string, b: string) {
  return (Date.parse(b) - Date.parse(a)) / 86400000;
}
export function moveDates<T extends { day: string | null }>(
  entries: T[],
  offset: number,
) {
  return entries.map((entry) => ({
    ...entry,
    day: entry.day ? addDays(entry.day, offset) : null,
  }));
}
export function firstAvailable(
  draft: Pick<Draft, "kind" | "startsOn" | "endsOn">,
  versions: (WindowDates & Pick<Version, "kind">)[],
  today: string,
) {
  const { startsOn, endsOn } = draft;
  if (!startsOn || !endsOn || endsOn < startsOn) return null;
  const duration = distance(startsOn, endsOn);
  let day = startsOn < today ? today : startsOn;
  for (const v of [...versions].sort((a, b) =>
    (a.effectiveFrom ?? "").localeCompare(b.effectiveFrom ?? ""),
  )) {
    if (
      v.kind !== draft.kind ||
      !v.effectiveFrom ||
      !v.effectiveTo ||
      v.effectiveTo < day
    )
      continue;
    if (v.effectiveFrom > addDays(day, duration)) break;
    day = addDays(v.effectiveTo, 1);
  }
  return day;
}
