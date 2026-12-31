import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import { ApiFailure, checked, ErrorNotice, useRequestKey } from "../requests";
import { foodStates, formatted } from "../plans/nutrition-types";
import type { FoodRef, MealEditorState } from "./types";

type Entry = { key: string; food: FoodRef; grams: string };
function fromSnapshot(
  item:
    | NonNullable<MealEditorState["record"]>["items"][number]
    | NonNullable<MealEditorState["slot"]>["slot"]["items"][number],
): Entry {
  return {
    key: item.id,
    food: { ...item, versionId: item.foodVersionId },
    grams: String(item.grams),
  };
}
export function MealEditor({
  total,
  target,
  initial,
  day,
  saved,
  reload,
  cancel,
  latestRevision,
}: {
  initial: MealEditorState;
  total: number;
  target?: number | null;
  day: string;
  saved: () => Promise<void>;
  reload: () => Promise<unknown>;
  cancel: () => void;
  latestRevision?: number;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    root.current?.scrollIntoView?.({ block: "start" });
  }, []);
  const me = useLoaderData<Identity>();
  const [id] = useState(
    () => initial.record?.id ?? initial.slot?.recordId ?? crypto.randomUUID(),
  );
  const [revision] = useState(
    initial.record?.revision ?? initial.slot?.revision ?? 0,
  );
  const [name, setName] = useState(
    initial.record?.name ?? initial.slot?.slot.name ?? "加餐",
  );
  const [entries, setEntries] = useState<Entry[]>(
    () => initial.record?.items.map(fromSnapshot) ?? [],
  );
  const [basket, setBasket] = useState<FoodRef[]>([]);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [state, setState] = useState<FoodRef["state"] | "">("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const requestKey = useRequestKey();
  const foods = useInfiniteQuery({
    queryKey: ["meal-food-picker", me.id, filter, state],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/library/foods", {
          params: {
            query: {
              search: filter || undefined,
              state: state || undefined,
              cursor: pageParam ?? undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const choices = foods.data?.pages.flatMap((page) => page.items) ?? [];
  const references = new Map<string, FoodRef>();
  for (const food of choices)
    references.set(food.versionId, {
      versionId: food.versionId,
      name: food.name,
      state: food.state,
      source: food.source,
      per100g: {
        energyKcal: food.energyKcal,
        proteinG: food.proteinG,
        fatG: food.fatG,
        carbohydrateG: food.carbohydrateG,
      },
    });
  const draftEnergy = entries.reduce(
    (sum, e) => sum + (Number(e.grams) * e.food.per100g.energyKcal) / 100,
    0,
  );
  const projected =
    total - (initial.record?.actual.energyKcal ?? 0) + draftEnergy;
  const lookup = () => {
    setFilter(search.trim());
    setSelected("");
  };
  return (
    <section ref={root} aria-label="实际饮食编辑" className="meal-form">
      <h2>登记实际饮食</h2>
      <p>
        {day} · {name}
      </p>
      {initial.slot && (
        <div className="recipe">
          <b>教练建议</b>
          {initial.slot.slot.items.map((i) => (
            <div className="line" key={i.id}>
              <span>
                {i.name} · {foodStates[i.state]}
              </span>
              <span>{i.grams} g</span>
            </div>
          ))}
        </div>
      )}
      <ErrorNotice error={error ?? foods.error} />
      {latestRevision != null && latestRevision !== revision && (
        <p role="alert">
          这餐已有新修订，当前输入已保留，请核对后关闭并重新编辑。
        </p>
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError(undefined);
          try {
            const body = {
              revision,
              mealSlotId:
                initial.slot?.slot.id ?? initial.record?.mealSlotId ?? null,
              eatenOn: day,
              name,
              status: "recorded" as const,
              items: entries.map((entry) => ({
                foodVersionId: entry.food.versionId,
                grams: Number(entry.grams),
              })),
            };
            checked(
              await api.PUT("/api/v1/meals/{mealId}", {
                params: {
                  path: { mealId: id },
                  header: {
                    "X-FitNourish-Request": "web",
                    "Idempotency-Key": requestKey.keyFor(body),
                  },
                },
                body,
              }),
            );
            await saved();
            requestKey.resetKey();
          } catch (reason) {
            setError(reason);
            if (
              reason instanceof ApiFailure &&
              reason.code === "REVISION_CONFLICT"
            )
              await reload();
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <Input
            id="meal-name"
            label="实际餐名"
            required
            maxLength={200}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {initial.slot && (
            <Button
              className="secondary"
              type="button"
              onClick={() => {
                if (
                  entries.length > 0 &&
                  !window.confirm("按计划填写会替换当前未保存的食物，继续？")
                )
                  return;
                setBasket([]);
                setEntries(initial.slot!.slot.items.map(fromSnapshot));
                setAdding(false);
              }}
            >
              按计划填写
            </Button>
          )}
          {entries.length > 0 && (
            <Button
              type="button"
              className="secondary"
              disabled={basket.length > 0}
              aria-expanded={adding}
              onClick={() => setAdding(!adding)}
            >
              {adding ? "收起食物库" : "＋ 追加食物"}
            </Button>
          )}
          {(!entries.length || adding) && (
            <>
              <div className="food-search">
                <Input
                  id="meal-food-search"
                  label="搜索食物名称"
                  enterKeyHint="search"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      lookup();
                    }
                  }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Button className="secondary" type="button" onClick={lookup}>
                  查询食物
                </Button>
              </div>
              <label htmlFor="meal-food-state">生熟状态</label>
              <select
                id="meal-food-state"
                value={state}
                onChange={(e) => {
                  setState(e.target.value as FoodRef["state"] | "");
                  setSelected("");
                }}
              >
                <option value="">全部状态</option>
                {Object.entries(foodStates).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="basket">
                {basket.length > 0 && (
                  <div className="actions">
                    {basket.map((f) => (
                      <button
                        className="secondary"
                        key={f.versionId}
                        type="button"
                        onClick={() => setBasket(basket.filter((v) => v !== f))}
                      >
                        {f.name} ×
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setEntries([
                          ...entries,
                          ...basket.map((food) => ({
                            food,
                            key: crypto.randomUUID(),
                            grams: "",
                          })),
                        ]);
                        setSelected("");
                        setBasket([]);
                        setAdding(false);
                      }}
                    >
                      添加已选 {basket.length} 项
                    </button>
                  </div>
                )}
              </div>
              <label htmlFor="meal-food">选择实际食物</label>
              <select
                id="meal-food"
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                <option value="">请选择</option>
                {choices.map((food) => (
                  <option key={food.versionId} value={food.versionId}>
                    {food.name}（{foodStates[food.state]}） · {food.energyKcal}{" "}
                    kcal / 100 g
                  </option>
                ))}
              </select>
              {foods.hasNextPage && (
                <Button
                  className="secondary"
                  type="button"
                  disabled={foods.isFetchingNextPage}
                  onClick={() => void foods.fetchNextPage()}
                >
                  载入更多食物
                </Button>
              )}
              <button
                type="button"
                className="secondary"
                disabled={
                  !references.has(selected) ||
                  basket.length + entries.length >= 50 ||
                  basket.some((f) => f.versionId === selected) ||
                  entries.some((e) => e.food.versionId === selected)
                }
                onClick={() => {
                  const food = references.get(selected);
                  if (food) setBasket([...basket, food]);
                  setSelected("");
                }}
              >
                选中并继续找
              </button>
              <Button
                type="button"
                disabled={
                  !references.has(selected) ||
                  basket.length > 0 ||
                  entries.some((e) => e.food.versionId === selected) ||
                  entries.length >= 50
                }
                onClick={() => {
                  const food = references.get(selected);
                  if (!food) return;
                  setEntries([
                    ...entries,
                    { key: crypto.randomUUID(), food, grams: "" },
                  ]);
                  setSelected("");
                  setAdding(false);
                }}
              >
                添加这种食物
              </Button>
            </>
          )}
          {entries.map((entry, index) => {
            const food = entry.food;
            return (
              <section key={entry.key}>
                <h3>
                  {index + 1}. {food.name}（{foodStates[food.state]}）
                </h3>
                <p>
                  每 100 g：{formatted(food.per100g.energyKcal, true)}{" "}
                  kcal；来源：{food.source}
                </p>
                <div className="portion">
                  <Input
                    inputMode="decimal"
                    id={`grams-${entry.key}`}
                    label="实际克数（g）"
                    required
                    type="number"
                    min="0.01"
                    max={10000}
                    step="0.01"
                    value={entry.grams}
                    onChange={(e) =>
                      setEntries(
                        entries.map((item) =>
                          item.key === entry.key
                            ? { ...item, grams: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                  <Button
                    className="danger"
                    type="button"
                    onClick={() =>
                      setEntries(
                        entries.filter((item) => item.key !== entry.key),
                      )
                    }
                  >
                    移除此食物
                  </Button>
                </div>
              </section>
            );
          })}
          {entries.length > 0 && entries.every((e) => Number(e.grams) > 0) && (
            <div className="estimate" aria-live="polite">
              <div className="line">
                本次填写合计{" "}
                <strong>{formatted(draftEnergy, true)} kcal</strong>
              </div>
              <div className="line">
                {(["proteinG", "carbohydrateG", "fatG"] as const).map(
                  (k, i) => (
                    <small key={k}>
                      {["蛋白质", "碳水", "脂肪"][i]}{" "}
                      {formatted(
                        entries.reduce(
                          (sum, e) =>
                            sum + (Number(e.grams) * e.food.per100g[k]) / 100,
                          0,
                        ),
                      )}{" "}
                      g
                    </small>
                  ),
                )}
              </div>
              {latestRevision === revision && (
                <div className="line projected">
                  <span>预计全天{initial.record ? "（替换原餐）" : ""}</span>
                  <strong>
                    {formatted(projected, true)} <span>kcal</span>
                  </strong>
                </div>
              )}
              {latestRevision === revision && target != null && (
                <div className="meal-goal">
                  <div className="meter">
                    <i
                      style={{
                        width:
                          (target > 0
                            ? Math.max(
                                0,
                                Math.min(100, (100 * projected) / target),
                              )
                            : 0) + "%",
                      }}
                    />
                  </div>
                  <div className="line">
                    <small>全天目标 {formatted(target, true)} kcal</small>
                    <b>
                      {Math.round(Math.abs(target - projected)) === 0
                        ? "已达到目标"
                        : (projected > target ? "超出约 " : "还差约 ") +
                          formatted(Math.abs(target - projected), true) +
                          " kcal"}
                    </b>
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="meal-commit">
            <Button disabled={entries.length === 0 || basket.length > 0}>
              {busy ? "正在保存…" : "保存实际饮食"}
            </Button>
            <Button type="button" className="secondary" onClick={cancel}>
              取消编辑
            </Button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
