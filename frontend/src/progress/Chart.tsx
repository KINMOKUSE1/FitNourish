import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
registerCharts([
  LineChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  SVGRenderer,
]);
export default function Chart({
  points,
  label,
  unit,
}: {
  points: { day: string; actual: number | null; target?: number | null }[];
  label: string;
  unit: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current?.clientWidth) return;
    const chart = init(host.current, undefined, { renderer: "svg" });
    const hasTarget = points.some((point) => point.target != null);
    chart.setOption({
      animation: false,
      grid: { left: 58, right: 14, top: 36, bottom: 42 },
      legend: { show: hasTarget },
      tooltip: { trigger: "axis" },
      xAxis: {
        type: "category",
        data: points.map((point) => point.day),
        axisLabel: {
          hideOverlap: true,
          formatter: (value: string) => value.slice(5),
        },
      },
      yAxis: { type: "value", name: unit },
      series: [
        {
          type: "line",
          name: "实际",
          showAllSymbol: true,
          connectNulls: false,
          data: points.map((point) => point.actual),
          itemStyle: {
            color: host.current.closest(".desk") ? "#171717" : "#23694e",
          },
        },
        ...(hasTarget
          ? [
              {
                type: "line",
                name: "目标",
                showAllSymbol: true,
                connectNulls: false,
                data: points.map((point) => point.target ?? null),
                lineStyle: { type: "dashed" },
                itemStyle: {
                  color: host.current.closest(".desk") ? "#999" : "#ac6b24",
                },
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
  }, [points, unit]);
  return (
    <div
      ref={host}
      role="img"
      aria-label={`${label}趋势图，详细数值见每日明细`}
      style={{ height: 260, width: "100%" }}
    />
  );
}
