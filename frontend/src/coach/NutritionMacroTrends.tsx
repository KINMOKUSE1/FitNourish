import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { components } from "../api.generated";
import { ChartCanvas } from "./charts/ChartCanvas";

type Data = components["schemas"]["ProgressView"];
type MacroKey = "proteinG" | "fatG" | "carbohydrateG";
const macros: { key: MacroKey; label: string }[] = [
  { key: "proteinG", label: "蛋白质" },
  { key: "fatG", label: "脂肪" },
  { key: "carbohydrateG", label: "碳水" },
];
const grams = (value: number | null | undefined) =>
  value == null
    ? "—"
    : value.toLocaleString("zh-CN", { maximumFractionDigits: 1 });

function macroOption(data: Data, key: MacroKey): EChartsCoreOption {
  return {
    animation: false,
    grid: { top: 8, right: 7, bottom: 8, left: 7 },
    tooltip: {
      trigger: "axis",
      confine: true,
      axisPointer: { type: "line" },
      valueFormatter: (value: unknown) =>
        typeof value === "number" ? grams(value) + " g" : "—",
    },
    xAxis: {
      type: "category",
      data: data.nutrition.daily.map((day) => day.day),
      boundaryGap: false,
      show: false,
    },
    yAxis: { type: "value", min: 0, show: false },
    series: [
      {
        type: "line",
        name: "实际",
        data: data.nutrition.daily.map((day) => day.actual?.[key] ?? null),
        connectNulls: false,
        smooth: false,
        symbol: "circle",
        symbolSize: 3,
        showSymbol: true,
        lineStyle: { color: "#bb3d21", width: 1.8 },
        itemStyle: { color: "#bb3d21" },
      },
      {
        type: "line",
        name: "目标",
        data: data.nutrition.daily.map((day) => day.targets?.[key] ?? null),
        connectNulls: false,
        smooth: false,
        symbol: "circle",
        symbolSize: 2,
        showSymbol: true,
        lineStyle: { color: "#ada596", width: 1.2, type: "dashed" },
        itemStyle: { color: "#ada596" },
      },
    ],
  };
}

export function NutritionMacroTrends({ data }: { data: Data }) {
  const charts = useMemo(
    () =>
      macros.map((macro) => ({
        ...macro,
        option: macroOption(data, macro.key),
      })),
    [data],
  );
  const finalDay = data.nutrition.daily.find(
    (day) => day.day === data.period.end,
  );
  return (
    <div
      className="nutrition-macro-trends"
      role="group"
      aria-label="营养素实际与目标趋势"
    >
      {charts.map(({ key, label, option }) => {
        const actual = grams(finalDay?.actual?.[key]);
        const target = grams(finalDay?.targets?.[key]);
        return (
          <section
            className="nutrition-macro-trend"
            key={key}
            aria-label={label}
          >
            <header>
              <h3>{label}</h3>
              <span
                aria-label={
                  data.period.end +
                  "实际 " +
                  actual +
                  " 克，目标 " +
                  target +
                  " 克"
                }
              >
                <strong>{actual}</strong>
                <small> / {target} g</small>
              </span>
            </header>
            <ChartCanvas
              option={option}
              height={76}
              label={label + "实际与目标趋势，单位克"}
            />
            <span className="sr-only">实际为实线，目标为虚线。</span>
          </section>
        );
      })}
    </div>
  );
}
