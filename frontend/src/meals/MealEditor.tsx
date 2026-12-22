import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import { ApiFailure, checked, ErrorNotice, useRequestKey } from "../requests";
import { foodStates, formatted } from "../plans/nutrition-types";
import type { FoodRef, MealEditorState } from "./types";

export function MealEditor({
  initial,
  day,
  saved,
  reload,
  cancel,
  latestRevision,
}: {
  initial: MealEditorState;
  day: string;
  saved: () => Promise<void>;
  reload: () => Promise<unknown>;
  cancel: () => void;
  latestRevision?: number;
}) {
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
  const [entries, setEntries] = useState(
    () =>
      initial.record?.items.map((item) => ({
        key: item.id,
        foodVersionId: item.foodVersionId,
        grams: String(item.grams),
      })) ?? [],
  );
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
  for (const item of [
    ...(initial.slot?.slot.items ?? []),
    ...(initial.record?.items ?? []),
  ])
    references.set(item.foodVersionId, {
      versionId: item.foodVersionId,
      name: item.name,
      state: item.state,
      source: item.source,
      per100g: item.per100g,
    });
  return (
    <section aria-label="实际饮食编辑">
      <h2>登记实际饮食</h2>
      <p>表单内容尚未计入摄入；明确保存后才记账。实际食物可以不同于计划。</p>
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
                foodVersionId: entry.foodVersionId,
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
              type="button"
              onClick={() => {
                if (
                  entries.length > 0 &&
                  !window.confirm("按计划填写会替换当前未保存的食物，继续？")
                )
                  return;
                setEntries(
                  initial.slot!.slot.items.map((item) => ({
                    key: crypto.randomUUID(),
                    foodVersionId: item.foodVersionId,
                    grams: String(item.grams),
                  })),
                );
              }}
            >
              按计划填写
            </Button>
          )}
          <Input
            id="meal-food-search"
            label="搜索食物名称"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button
            type="button"
            onClick={() => {
              setFilter(search.trim());
              setSelected("");
            }}
          >
            查询食物
          </Button>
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
          <label htmlFor="meal-food">选择实际食物</label>
          <select
            id="meal-food"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">请选择</option>
            {choices.map((food) => (
              <option key={food.versionId} value={food.versionId}>
                {food.name}（{foodStates[food.state]}）
              </option>
            ))}
          </select>
          {foods.hasNextPage && (
            <Button
              type="button"
              disabled={foods.isFetchingNextPage}
              onClick={() => void foods.fetchNextPage()}
            >
              载入更多食物
            </Button>
          )}
          <Button
            type="button"
            disabled={!selected || entries.length >= 50}
            onClick={() => {
              setEntries([
                ...entries,
                {
                  key: crypto.randomUUID(),
                  foodVersionId: selected,
                  grams: "",
                },
              ]);
              setSelected("");
            }}
          >
            添加这种食物
          </Button>
          {entries.map((entry, index) => {
            const food = references.get(entry.foodVersionId);
            return (
              <section key={entry.key}>
                <h3>
                  {index + 1}. {food?.name ?? "食物版本"}
                  {food ? `（${foodStates[food.state]}）` : ""}
                </h3>
                {food && (
                  <p>
                    每 100 g：{formatted(food.per100g.energyKcal, true)}{" "}
                    kcal；来源：{food.source}
                  </p>
                )}
                <Input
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
                  type="button"
                  onClick={() =>
                    setEntries(entries.filter((item) => item.key !== entry.key))
                  }
                >
                  移除此食物
                </Button>
              </section>
            );
          })}
          <Button disabled={entries.length === 0}>
            {busy ? "正在保存…" : "保存实际饮食"}
          </Button>
          <Button type="button" onClick={cancel}>
            取消编辑
          </Button>
        </fieldset>
      </form>
    </section>
  );
}
