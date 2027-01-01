import "./charts.css";
import { useMemo } from "react";
import { ChartCanvas } from "./ChartCanvas";

// Apache ECharts' official doughnut example; center-label layout follows shadcn radial charts.
export function CompletionRing({
  value,
  label,
  size = 76,
}: {
  value: number | null;
  label: string;
  size?: number;
}) {
  const option = useMemo(() => {
    const percent = value == null ? 0 : Math.min(100, Math.max(0, value));
    return {
      animation: false,
      series: [
        {
          type: "pie",
          radius: ["78%", "96%"],
          center: ["50%", "50%"],
          startAngle: 90,
          clockwise: true,
          silent: true,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { disabled: true },
          data: [
            { value: percent, itemStyle: { color: "#bb3d21" } },
            { value: 100 - percent, itemStyle: { color: "#eeece7" } },
          ],
        },
      ],
    };
  }, [value]);
  return (
    <div className="completion-ring" style={{ width: size, height: size }}>
      <ChartCanvas
        option={option}
        label={label + (value == null ? "，无可统计安排" : " " + value + "%")}
        height={size}
      />
      <span aria-hidden="true">
        {value == null
          ? "—"
          : value.toLocaleString("zh-CN", { maximumFractionDigits: 1 })}
        <small>{value == null ? "" : "%"}</small>
      </span>
    </div>
  );
}
