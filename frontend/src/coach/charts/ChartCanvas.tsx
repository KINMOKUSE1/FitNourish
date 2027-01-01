import { useEffect, useRef } from "react";
import {
  init,
  use as registerCharts,
  type EChartsCoreOption,
} from "echarts/core";
import { BarChart, PieChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

registerCharts([
  BarChart,
  PieChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  SVGRenderer,
]);

/** Shared React host for the project's ECharts SVG renderer. */
export function ChartCanvas({
  option,
  label,
  height,
}: {
  option: EChartsCoreOption;
  label: string;
  height: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<ReturnType<typeof init> | null>(null);
  useEffect(() => {
    if (!host.current) return;
    const chart = init(host.current, undefined, { renderer: "svg" });
    instance.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      instance.current = null;
      chart.dispose();
    };
  }, []);
  useEffect(() => {
    instance.current?.setOption(option, true);
  }, [option]);
  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      style={{ height, width: "100%" }}
    />
  );
}
