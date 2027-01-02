export function metricNumber(value: number | null | undefined) {
  return value == null
    ? "—"
    : value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}
export function measuredDay(time: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(time));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
