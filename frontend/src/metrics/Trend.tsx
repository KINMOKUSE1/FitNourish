import Chart from "../progress/Chart";
import type { Measurement } from "./fields";
export default function Trend({
  items,
  label,
}: {
  items: Measurement[];
  label: string;
}) {
  const sorted = [...items].sort(
    (a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt),
  );
  return (
    <Chart
      key={label + sorted.length}
      measurement
      label={label}
      unit={label.split("（")[1]?.replace("）", "") ?? ""}
      points={sorted.map((i) => ({ day: i.measuredAt, actual: i.value }))}
    />
  );
}
