import { useMemo } from "react";
import { ChartCanvas } from "./ChartCanvas";
import type { Measurement } from "../../metrics/fields";

export function MiniTrend({
  items,
  label,
  unit,
}: {
  items: Measurement[];
  label: string;
  unit: string;
}) {
  const option = useMemo(
    () => ({
      animation: false,
      grid: { left: 5, right: 5, top: 7, bottom: 5 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "#fff",
        borderColor: "#e5e1d8",
        textStyle: { fontSize: 11, color: "#514b42" },
        valueFormatter: (value: unknown) =>
          Number(Array.isArray(value) ? value[1] : value).toLocaleString(
            "zh-CN",
          ) +
          " " +
          unit,
      },
      xAxis: { type: "time", show: false },
      yAxis: { type: "value", scale: true, show: false },
      series: [
        {
          type: "line",
          name: label,
          connectNulls: false,
          data: [...items]
            .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
            .map((item) => [Date.parse(item.measuredAt), item.value]),
          symbolSize: 4,
          showSymbol: items.length === 1,
          lineStyle: { width: 2, color: "#706a5e" },
          itemStyle: { color: "#706a5e" },
          areaStyle: { color: "#e9e4d8", opacity: 0.45 },
        },
      ],
    }),
    [items, label, unit],
  );
  return (
    <ChartCanvas
      option={option}
      label={label + "最近测量趋势，详细记录见体测与目标"}
      height={58}
    />
  );
}
