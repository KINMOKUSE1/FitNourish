import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart, BarChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
registerCharts([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  SVGRenderer,
]);
export default function Chart({
  points,
  label,
  unit,
  kind = "line",
  height = 230,
}: {
  points: { day: string; actual: number | null; target?: number | null }[];
  label: string;
  unit: string;
  kind?: "line" | "bar";
  height?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current?.clientWidth) return;
    const chart = init(host.current, undefined, { renderer: "svg" });
    const target = points.some((p) => p.target != null),
      coach = !!host.current.closest(".desk");
    const actualColor = coach ? "#55544b" : "#bb3d21";
    chart.setOption({
      animation: false,
      textStyle: {
        fontFamily: "inherit",
        fontSize: coach ? 11 : 12,
        color: "#868278",
      },
      grid: {
        left: 48,
        right: 16,
        top: target ? 42 : 22,
        bottom: 34,
        containLabel: false,
      },
      legend: {
        show: target,
        top: 0,
        right: 0,
        itemWidth: 16,
        itemHeight: 8,
        textStyle: { color: "#868278", fontSize: coach ? 11 : 12 },
      },
      tooltip: {
        confine: true,
        trigger: "axis",
        axisPointer: { type: kind === "bar" ? "shadow" : "line" },
        backgroundColor: "#fff",
        borderColor: "#e5e1d8",
        textStyle: { fontSize: 12, color: "#39372f" },
        valueFormatter: (value: unknown) =>
          value == null || value === "-"
            ? "未记录"
            : Number(value).toLocaleString("zh-CN") + " " + unit,
      },
      xAxis: {
        type: "category",
        data: points.map((p) => p.day),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#e5e1d8" } },
        axisLabel: {
          hideOverlap: true,
          color: "#8d887d",
          margin: 12,
          formatter: (v: string) => v.slice(5),
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        splitNumber: 3,
        axisLabel: { color: "#8d887d" },
        splitLine: { lineStyle: { color: "#efede7", type: "dashed" } },
        axisLine: { show: false },
      },
      series: [
        {
          type: kind,
          name: "实际",
          data: points.map((p) => p.actual),
          connectNulls: false,
          barMaxWidth: 24,
          barMinHeight: 2,
          itemStyle: {
            color: actualColor,
            borderRadius: kind === "bar" ? [5, 5, 0, 0] : 0,
          },
          lineStyle: { width: 2 },
          symbolSize: 5,
          emphasis: { itemStyle: { color: "#bb3d21" } },
          ...(kind === "bar" ? {} : { showAllSymbol: true }),
        },
        ...(target
          ? [
              {
                type: "line",
                name: "目标",
                data: points.map((p) => p.target ?? null),
                connectNulls: false,
                symbol: "none",
                lineStyle: { type: "dashed", width: 1.5, color: "#b4ada0" },
                itemStyle: { color: "#b4ada0" },
              },
            ]
          : []),
      ],
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [points, unit, kind]);
  return (
    <div
      ref={host}
      role="img"
      aria-label={
        label + (kind === "bar" ? "柱状图" : "趋势图") + "，详细数值见每日明细"
      }
      style={{ height, width: "100%" }}
    />
  );
}
