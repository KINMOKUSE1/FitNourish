import { PlanLine } from "./PlanLine";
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
  focusId,
  value,
  onChange,
  references,
  day,
}: {
  focusId?: string;
  value: NutritionContent;
  onChange: (value: NutritionContent) => void;
  references: Food[];
  day: string;
}) {
  const [selectedFoods, remember] = useState<Food[]>([]);
  const available = [...references, ...selectedFoods];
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
          hidden={!!focusId && date.id !== focusId}
          id={"entry-" + date.id}
          key={date.id}
          className="plan-session"
        >
          <PlanLine
            variant="session-head"
            name={"全天目标 · " + (date.targets.energyKcal ?? "待填") + " kcal"}
            label={"编辑营养日 " + (index + 1) + " 目标和日期"}
            initiallyOpen={!date.meals.length || !date.day}
            summary={
              <>
                <time>
                  {date.day?.slice(5).replace("-", " / ") ?? "待排期"}
                </time>
                <small>
                  {date.meals.length} 餐 ·{" "}
                  {date.meals.reduce((sum, m) => sum + m.items.length, 0)}{" "}
                  项食物
                </small>
              </>
            }
          >
            <Input
              id={`nutrition-date-${date.id}`}
              label="营养安排日期"
              type="date"
              value={date.day ?? ""}
              onChange={(e) => replace(index, { day: e.target.value || null })}
            />
            <fieldset className="step-fields targets">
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
            <Button
              type="button"
              className="danger"
              onClick={() =>
                onChange({ days: value.days.filter((d) => d.id !== date.id) })
              }
            >
              移除这一天
            </Button>
          </PlanLine>
          <DayEstimate date={date} available={available} />
          {date.meals.map((meal, mealIndex) => {
            const updateMeal = (change: Partial<typeof meal>) =>
              replace(index, {
                meals: date.meals.map((m, i) =>
                  i === mealIndex ? { ...m, ...change } : m,
                ),
              });
            const rows = meal.items.map((i) => ({
              grams: i.grams,
              food: available.find((f) => f.versionId === i.foodVersionId),
            }));
            const ready =
              rows.length > 0 && rows.every((r) => r.food && r.grams);
            return (
              <PlanLine
                key={meal.id}
                initiallyOpen={!ready}
                label={"编辑餐次 " + (mealIndex + 1)}
                name={meal.name || "未命名餐次"}
                summary={
                  <>
                    <span className="food-sequence">
                      {rows.map(({ food, grams }, i) => (
                        <span key={i}>
                          {food
                            ? food.name + " · " + foodStates[food.state]
                            : "待选"}{" "}
                          {grams ?? "—"} g
                        </span>
                      ))}
                    </span>
                    <small>
                      {ready
                        ? rounded(
                            rows.reduce(
                              (n, r) =>
                                n + (r.food!.energyKcal * r.grams!) / 100,
                              0,
                            ),
                          ) + " kcal"
                        : "待补齐"}
                    </small>
                  </>
                }
              >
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
                      references={available}
                      remember={(food) =>
                        remember((items) => [
                          ...items.filter(
                            (f) => f.versionId !== food.versionId,
                          ),
                          food,
                        ])
                      }
                      onChange={(change) =>
                        updateMeal({
                          items: meal.items.map((f, i) =>
                            i === itemIndex ? change : f,
                          ),
                        })
                      }
                    />
                    <Button
                      className="danger"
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
                  className="danger"
                  type="button"
                  onClick={() =>
                    replace(index, {
                      meals: date.meals.filter((_, i) => i !== mealIndex),
                    })
                  }
                >
                  移除餐次
                </Button>
              </PlanLine>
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
function rounded(value: number) {
  return +value.toFixed(1);
}
function FoodPicker({
  remember,
  value,
  onChange,
  references,
}: {
  remember: (food: Food) => void;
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
      <details className="resource-picker" open={!value.foodVersionId}>
        <summary>
          {selected ? (
            <>
              {selected.name} · {foodStates[selected.state]} <span>更换</span>
            </>
          ) : (
            "选择食物"
          )}
        </summary>
        <div className="field">
          <label htmlFor={`${id}-search`}>搜索可选食物</label>
          <input
            id={`${id}-search`}
            value={input}
            maxLength={200}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>
        <Button
          className="secondary"
          type="button"
          onClick={() => setSearch(input)}
        >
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
            onChange={(e) => {
              const food = choices.find((c) => c.versionId === e.target.value);
              if (food) remember(food);
              onChange({ ...value, foodVersionId: e.target.value || null });
            }}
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
            className="secondary"
            type="button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            更多可选食物
          </Button>
        )}
      </details>
      {selected && (
        <p>
          每 100 g：{selected.energyKcal} kcal，蛋白质 {selected.proteinG}{" "}
          g，脂肪 {selected.fatG} g，碳水 {selected.carbohydrateG} g。来源：
          {selected.source}
          {value.grams != null && value.grams > 0 && (
            <strong>
              {" "}
              · 此份约 {rounded((selected.energyKcal * value.grams) / 100)} kcal
            </strong>
          )}{" "}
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
function DayEstimate({
  date,
  available,
}: {
  date: NutritionContent["days"][number];
  available: Food[];
}) {
  const items = date.meals
    .flatMap((meal) => meal.items)
    .map((i) => ({
      grams: i.grams,
      food: available.find((f) => f.versionId === i.foodVersionId),
    }));
  if (!items.length || items.some((i) => !i.food || !i.grams))
    return <p className="hint">选好食物并填写克数后可对照全天目标。</p>;
  return (
    <div className="allocation">
      <small>已编排餐次 / 全天目标</small>
      <div>
        {(["energyKcal", "proteinG", "fatG", "carbohydrateG"] as const).map(
          (k, i) => {
            const planned = items.reduce(
              (sum, item) => sum + (item.food![k] * item.grams!) / 100,
              0,
            );
            const goal = date.targets[k];
            return (
              <div key={k}>
                <span>{["热量", "蛋白质", "脂肪", "碳水"][i]}</span>
                <b>{+planned.toFixed(1)}</b> / {goal ?? "—"} {i ? "g" : "kcal"}
                {goal != null && (
                  <small>
                    {planned > goal ? "超出 " : "差 "}
                    {+Math.abs(goal - planned).toFixed(1)} {i ? "g" : "kcal"}
                  </small>
                )}
                {goal != null && goal > 0 && (
                  <div className="meter">
                    <i
                      style={{
                        width: Math.min(100, (100 * planned) / goal) + "%",
                      }}
                    />
                  </div>
                )}
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}
