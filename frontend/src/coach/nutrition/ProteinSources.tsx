import { useMemo } from "react";
import { ArrowUpRight, Utensils } from "lucide-react";
import { Progress } from "../../../preview/ui/progress";
import type { MealRecord } from "../../meals/types";
import { assetFor } from "../../library/LibraryBrowse";
import { foodStates } from "../../plans/nutrition-types";

type Food = MealRecord["items"][number];
type ProteinSource = {
  key: string;
  foodId: string;
  name: string;
  state: Food["state"];
  proteinG: number;
  recordIds: string[];
  mealNames: string[];
};
const grams = (value: number) =>
  value.toLocaleString("zh-CN", {
    maximumFractionDigits: value > 0 && value < 0.1 ? 2 : 1,
  });

function proteinSources(records: MealRecord[]): ProteinSource[] {
  const sources = new Map<string, ProteinSource>();
  for (const record of records) {
    if (record.status !== "recorded") continue;
    for (const item of record.items) {
      if (item.actual.proteinG <= 0) continue;
      const key = item.foodId + ":" + item.state;
      const source = sources.get(key) ?? {
        key,
        foodId: item.foodId,
        name: item.name,
        state: item.state,
        proteinG: 0,
        recordIds: [],
        mealNames: [],
      };
      source.proteinG += item.actual.proteinG;
      if (!source.recordIds.includes(record.id))
        source.recordIds.push(record.id);
      if (!source.mealNames.includes(record.name))
        source.mealNames.push(record.name);
      sources.set(key, source);
    }
  }
  return [...sources.values()]
    .sort(
      (a, b) =>
        b.proteinG - a.proteinG || a.name.localeCompare(b.name, "zh-CN"),
    )
    .slice(0, 4);
}

export function ProteinSources({
  records,
  onSelect,
}: {
  records: MealRecord[];
  onSelect: (recordId: string, foodId: string, state: Food["state"]) => void;
}) {
  const sources = useMemo(() => proteinSources(records), [records]);
  const maximum = sources[0]?.proteinG;
  const recorded = records.some((record) => record.status === "recorded");
  return (
    <section className="protein-sources" aria-label="当日蛋白质主要来源">
      <header className="protein-sources-heading">
        <h2>蛋白质主要来源</h2>
        <small>当日已记录 · 来源比较</small>
      </header>
      {maximum && sources.length ? (
        <div className="protein-source-list">
          {sources.map((source) => {
            const asset = assetFor(source.name);
            const value = (source.proteinG / maximum) * 100;
            const meals = source.mealNames.filter(Boolean).join("、");
            return (
              <div className="protein-source-row" key={source.key}>
                <button
                  type="button"
                  className="protein-source-select"
                  title={
                    source.name +
                    "（" +
                    foodStates[source.state] +
                    "） · " +
                    meals
                  }
                  onClick={() =>
                    onSelect(source.recordIds[0], source.foodId, source.state)
                  }
                >
                  <span className="sr-only">
                    {source.name +
                      "，蛋白质 " +
                      grams(source.proteinG) +
                      " 克，来自" +
                      (meals || "饮食记录") +
                      "，查看所属餐次"}
                  </span>
                </button>
                <span className="protein-source-media">
                  {asset ? (
                    <img src={asset.images[0]} alt="" loading="lazy" />
                  ) : (
                    <Utensils size={18} aria-hidden="true" />
                  )}
                </span>
                <div className="protein-source-content">
                  <strong>{source.name}</strong>
                  <small>
                    {foodStates[source.state]}
                    {meals ? " · " + meals : ""}
                  </small>
                  <Progress
                    className="h-[3px]"
                    value={value}
                    aria-label={source.name + "来源量与最大来源对比"}
                    getValueLabel={() => grams(source.proteinG) + "克蛋白质"}
                  />
                </div>
                <span className="protein-source-value">
                  <strong>
                    {grams(source.proteinG)}
                    <small> g</small>
                  </strong>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="protein-sources-empty">
          <Utensils size={20} aria-hidden="true" />
          <span>
            {recorded ? "已记录餐次暂无蛋白质来源" : "记录饮食后查看蛋白质来源"}
          </span>
        </div>
      )}
    </section>
  );
}
