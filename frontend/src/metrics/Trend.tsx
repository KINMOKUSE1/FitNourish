import { useEffect, useRef } from "react";
import { init, use as registerCharts } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { Measurement } from "./fields";
registerCharts([LineChart, GridComponent, TooltipComponent, SVGRenderer]);

export default function Trend({
  items,
  label,
  height = 260,
}: {
  items: Measurement[];
  label: string;
  height?: number;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = element.current;
    if (!host || !host.clientWidth) return;
    const chart = init(host, undefined, { renderer: "svg" });
    chart.setOption({
      animation: false,
      grid: { left: 52, right: 16, bottom: 38, top: 20 },
      tooltip: { trigger: "axis", confine: true },
      xAxis: {
        type: "time",
        splitNumber: 3,
        axisLabel: {
          hideOverlap: true,
          formatter: (value: number) =>
            new Date(value).toLocaleDateString("zh-CN", {
              month: "2-digit",
              day: "2-digit",
            }),
        },
      },
      yAxis: { type: "value", scale: true },
      series: [
        {
          type: "line",
          name: label,
          connectNulls: false,
          data: [...items]
            .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
            .map((item) => [Date.parse(item.measuredAt), item.value]),
          itemStyle: { color: host.closest(".desk") ? "#171717" : "#bb3d21" },
        },
      ],
    });
    const resize = () => chart.resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [items, label]);
  return (
    <div
      ref={element}
      role="img"
      aria-label={`${label}趋势图，详细数值见下方测量历史`}
      style={{ height, width: "100%" }}
    />
  );
}
