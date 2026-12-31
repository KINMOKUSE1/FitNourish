import { useId, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import { checked, ErrorNotice } from "../requests";
import {
  emptyTargets,
  foodStates,
  nutrientLabels,
  type Food,
  type FoodItem,
  type NutritionContent,
} from "./nutrition-types";
export function NutritionContentEditor({
  value,
  onChange,
  references,
  day,
}: {
  value: NutritionContent;
  onChange: (value: NutritionContent) => void;
  references: Food[];
  day: string;
}) {
  const replace = (
    index: number,
    changed: Partial<NutritionContent["days"][number]>,
  ) =>
    onChange({
      days: value.days.map((d, i) => (i === index ? { ...d, ...changed } : d)),
    });
  return (
    <fieldset className="step-fields">
      <legend>每日目标与餐次</legend>
      {value.days.length === 0 && (
        <p>尚未安排餐次。可先保存不完整草稿，交付前补齐。</p>
      )}
      {value.days.map((date, index) => (
        <article
          key={date.id}
          id={"entry-" + date.id}
          className="plan-session scroll-mt-16"
        >
          <h2>营养日 {index + 1}</h2>
          <Input
            id={`nutrition-date-${date.id}`}
            label="营养安排日期"
            type="date"
            value={date.day ?? ""}
            onChange={(e) => replace(index, { day: e.target.value || null })}
          />
          <fieldset className="step-fields">
            <legend>每日目标</legend>
            {(
              Object.keys(nutrientLabels) as (keyof typeof nutrientLabels)[]
            ).map((key) => (
              <Input
                key={key}
                id={`nutrition-target-${date.id}-${key}`}
                label={`每日目标${nutrientLabels[key]}`}
                type="number"
                min="0"
                step="0.0001"
                value={date.targets[key] ?? ""}
                onChange={(e) =>
                  replace(index, {
                    targets: {
                      ...date.targets,
                      [key]:
                        e.target.value === "" ? null : e.target.valueAsNumber,
                    },
                  })
                }
              />
            ))}
          </fieldset>
          {date.meals.map((meal, mealIndex) => {
            const updateMeal = (change: Partial<typeof meal>) =>
              replace(index, {
                meals: date.meals.map((m, i) =>
                  i === mealIndex ? { ...m, ...change } : m,
                ),
              });
            return (
              <section key={meal.id} className="plan-exercise">
                <h3>第 {mealIndex + 1} 餐</h3>
                <Input
                  id={`nutrition-meal-${meal.id}`}
                  label="餐次名称"
                  maxLength={200}
                  value={meal.name}
                  onChange={(e) => updateMeal({ name: e.target.value })}
                />
                {meal.items.map((item, itemIndex) => (
                  <section key={item.id} className="target-row">
                    <FoodPicker
                      value={item}
                      references={references}
                      onChange={(change) =>
                        updateMeal({
                          items: meal.items.map((f, i) =>
                            i === itemIndex ? change : f,
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      onClick={() =>
                        updateMeal({
                          items: meal.items.filter((_, i) => i !== itemIndex),
                        })
                      }
                    >
                      移除这项食物
                    </Button>
                  </section>
                ))}
                <Button
                  type="button"
                  disabled={meal.items.length >= 50}
                  onClick={() =>
                    updateMeal({
                      items: [
                        ...meal.items,
                        {
                          id: crypto.randomUUID(),
                          foodVersionId: null,
                          grams: null,
                        },
                      ],
                    })
                  }
                >
                  添加食物
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    replace(index, {
                      meals: date.meals.filter((_, i) => i !== mealIndex),
                    })
                  }
                >
                  移除餐次
                </Button>
              </section>
            );
          })}
          <Button
            type="button"
            disabled={date.meals.length >= 12}
            onClick={() =>
              replace(index, {
                meals: [
                  ...date.meals,
                  {
                    id: crypto.randomUUID(),
                    name: `第 ${date.meals.length + 1} 餐`,
                    items: [],
                  },
                ],
              })
            }
          >
            添加餐次
          </Button>
          <Button
            type="button"
            onClick={() =>
              onChange({ days: value.days.filter((_, i) => i !== index) })
            }
          >
            移除这一天
          </Button>
        </article>
      ))}
      <Button
        type="button"
        disabled={value.days.length >= 91}
        onClick={() =>
          onChange({
            days: [
              ...value.days,
              {
                id: crypto.randomUUID(),
                day,
                targets: emptyTargets(),
                meals: [],
              },
            ],
          })
        }
      >
        添加营养日
      </Button>
    </fieldset>
  );
}
function FoodPicker({
  value,
  onChange,
  references,
}: {
  value: FoodItem;
  onChange: (value: FoodItem) => void;
  references: Food[];
}) {
  const me = useLoaderData<Identity>();
  const id = useId();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["food-choices", me.id, search, state],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/library/foods", {
          params: { query: { search, state, cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const choices = query.data?.pages.flatMap((p) => p.items) ?? [];
  const selected =
    choices.find((f) => f.versionId === value.foodVersionId) ??
    references.find((f) => f.versionId === value.foodVersionId);
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-search`}>搜索可选食物</label>
        <input
          id={`${id}-search`}
          value={input}
          maxLength={200}
          onChange={(e) => setInput(e.target.value)}
        />
      </div>
      <Button type="button" onClick={() => setSearch(input)}>
        搜索食物
      </Button>
      <div className="field">
        <label htmlFor={`${id}-state`}>筛选生熟状态</label>
        <select
          id={`${id}-state`}
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">全部状态</option>
          {Object.entries(foodStates).map(([key, text]) => (
            <option key={key} value={key}>
              {text}
            </option>
          ))}
        </select>
      </div>
      <ErrorNotice error={query.error} />
      <div className="field">
        <label htmlFor={`${id}-food`}>选择食物</label>
        <select
          id={`${id}-food`}
          value={value.foodVersionId ?? ""}
          onChange={(e) =>
            onChange({ ...value, foodVersionId: e.target.value || null })
          }
        >
          <option value="">暂未选择</option>
          {value.foodVersionId &&
            !choices.some((f) => f.versionId === value.foodVersionId) && (
              <option value={value.foodVersionId}>
                {selected?.name ?? "原食物版本"}
                （当前不在可选列表，请搜索或替换）
              </option>
            )}
          {choices.map((f) => (
            <option key={f.versionId} value={f.versionId}>
              {f.name} · {foodStates[f.state]}
            </option>
          ))}
        </select>
      </div>
      {query.hasNextPage && (
        <Button
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          更多可选食物
        </Button>
      )}
      {selected && (
        <p>
          每 100 g：{selected.energyKcal} kcal，蛋白质 {selected.proteinG}{" "}
          g，脂肪 {selected.fatG} g，碳水 {selected.carbohydrateG} g。来源：
          {selected.source}
          {selected.isDemo ? "（教学示例）" : ""}
        </p>
      )}
      <Input
        id={`${id}-grams`}
        label="计划克数（g）"
        type="number"
        min="0.01"
        step="0.01"
        value={value.grams ?? ""}
        onChange={(e) =>
          onChange({
            ...value,
            grams: e.target.value === "" ? null : e.target.valueAsNumber,
          })
        }
      />
    </>
  );
}
