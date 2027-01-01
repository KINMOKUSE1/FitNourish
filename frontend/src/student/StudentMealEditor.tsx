import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Minus, Plus, Trash2, Utensils } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../preview/ui/dialog";
import { saveMeal } from "../meals/mutations";
import { ApiFailure, ErrorNotice, useRequestKey } from "../requests";
import { FoodPickerDialog } from "../plans/FoodPickerDialog";
import { foodStates, type Food } from "../plans/nutrition-types";
import type {
  FoodRef,
  MealEditorState,
  MealRecord,
  Nutrients,
} from "../meals/types";
import { LibraryPicture } from "./LibraryPicture";
import { nutrientNumber } from "./NutritionSummary";
type Entry = { key: string; foodVersionId: string; grams: string };
const signature = (name: string, entries: Entry[]) =>
  JSON.stringify({
    name,
    items: entries.map(({ foodVersionId, grams }) => ({
      foodVersionId,
      grams,
    })),
  });
const snapshot = (initial: MealEditorState) =>
  initial.record?.items.map((item) => ({
    key: item.id,
    foodVersionId: item.foodVersionId,
    grams: String(item.grams),
  })) ?? [];
const amounts = (
  entries: Entry[],
  references: Map<string, FoodRef>,
): Nutrients | null => {
  if (!entries.length) return null;
  const total: Nutrients = {
    energyKcal: 0,
    proteinG: 0,
    fatG: 0,
    carbohydrateG: 0,
  };
  for (const entry of entries) {
    const food = references.get(entry.foodVersionId),
      grams = Number(entry.grams);
    if (
      !food ||
      !entry.grams ||
      !Number.isFinite(grams) ||
      grams < 0.01 ||
      grams > 10000
    )
      return null;
    for (const key of Object.keys(total) as (keyof Nutrients)[])
      total[key] += (food.per100g[key] * grams) / 100;
  }
  return total;
};
export function StudentMealEditor({
  initial,
  day,
  latestRevision,
  onSaved,
  onDirtyChange,
  onBusyChange,
  onRefresh,
  onReload,
  disabled = false,
  syncError,
}: {
  initial: MealEditorState;
  day: string;
  latestRevision?: number;
  onSaved: (record: MealRecord) => Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onRefresh: () => Promise<unknown>;
  onReload: () => void;
  disabled?: boolean;
  syncError?: unknown;
}) {
  const [id] = useState(
    () => initial.record?.id ?? initial.slot?.recordId ?? crypto.randomUUID(),
  );
  const [revision] = useState(
    initial.record?.revision ?? initial.slot?.revision ?? 0,
  );
  const [initialName] = useState(
    initial.record?.name ?? initial.slot?.slot.name ?? "加餐",
  );
  const [name, setName] = useState(initialName);
  const [entries, setEntries] = useState<Entry[]>(() => snapshot(initial));
  const [original] = useState(() => signature(initialName, snapshot(initial)));
  const [picked, setPicked] = useState<Map<string, FoodRef>>(() => new Map());
  const [picker, setPicker] = useState(false),
    [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const lock = useRef(false),
    requestKey = useRequestKey(),
    formId = useId();
  const references = new Map<string, FoodRef>(picked);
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
  const dirty = signature(name, entries) !== original;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const stale = latestRevision != null && latestRevision !== revision;
  const total = amounts(entries, references);
  const bringPlan = () => {
    setEntries(
      initial.slot!.slot.items.map((item) => ({
        key: crypto.randomUUID(),
        foodVersionId: item.foodVersionId,
        grams: String(item.grams),
      })),
    );
    setReplace(false);
  };
  const choose = (food: Food) => {
    setPicked((prev) =>
      new Map(prev).set(food.versionId, {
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
      }),
    );
    setEntries((prev) => [
      ...prev,
      { key: crypto.randomUUID(), foodVersionId: food.versionId, grams: "100" },
    ]);
    setPicker(false);
  };
  const change = (key: string, grams: string) =>
    setEntries((prev) =>
      prev.map((entry) => (entry.key === key ? { ...entry, grams } : entry)),
    );
  return (
    <>
      <form
        id={formId}
        className="student-meal-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current || disabled || stale || !total || !name.trim())
            return;
          lock.current = true;
          setBusy(true);
          onBusyChange(true);
          setError(undefined);
          try {
            const body = {
              revision,
              mealSlotId:
                initial.slot?.slot.id ?? initial.record?.mealSlotId ?? null,
              eatenOn: day,
              name: name.trim(),
              status: "recorded" as const,
              items: entries.map((entry) => ({
                foodVersionId: entry.foodVersionId,
                grams: Number(entry.grams),
              })),
            };
            const record = await saveMeal(id, body, requestKey.keyFor(body));
            requestKey.resetKey();
            onDirtyChange(false);
            await onSaved(record);
          } catch (reason) {
            setError(reason);
            if (
              reason instanceof ApiFailure &&
              ["REVISION_CONFLICT", "MEAL_ALREADY_EXISTS"].includes(reason.code)
            )
              await onRefresh();
          } finally {
            lock.current = false;
            setBusy(false);
            onBusyChange(false);
          }
        }}
      >
        <fieldset disabled={busy || disabled} className="student-meal-fields">
          {!initial.slot && (
            <div className="student-meal-name">
              <label htmlFor={`${formId}-name`}>餐次名称</label>
              <Input
                className="h-11 text-base md:text-base"
                id={`${formId}-name`}
                required
                maxLength={200}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：下午加餐"
              />
            </div>
          )}
          <ErrorNotice error={error ?? syncError} />
          {stale && !busy && (
            <div className="student-meal-stale">
              <span>这餐已有更新，当前输入仍保留。</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onReload}
              >
                载入最新记录
              </Button>
            </div>
          )}
          {initial.slot && (
            <div className="student-meal-plan-fill">
              <div>
                <Copy size={17} />
                <span>
                  推荐 {initial.slot.slot.items.length} 种食物 ·{" "}
                  {nutrientNumber(initial.slot.slot.planned.energyKcal, true)}{" "}
                  kcal
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  entries.length ? setReplace(true) : bringPlan()
                }
              >
                带入推荐食物
              </Button>
            </div>
          )}
          {!entries.length && (
            <div className="student-meal-empty">
              <Utensils size={29} />
              <h3>这餐吃了什么？</h3>
              <p>
                {initial.slot
                  ? "带入推荐食物后改克数，或自己选择。"
                  : "选食物、填克数，就能记下一餐。"}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPicker(true)}
              >
                <Plus size={18} />
                选择食物
              </Button>
            </div>
          )}
          <div className="student-meal-entry-list">
            {entries.map((entry) => {
              const food = references.get(entry.foodVersionId),
                grams = Number(entry.grams),
                valid =
                  !!entry.grams &&
                  Number.isFinite(grams) &&
                  grams >= 0.01 &&
                  grams <= 10000;
              return (
                <section className="student-meal-entry" key={entry.key}>
                  <div className="student-meal-entry-title">
                    <LibraryPicture
                      kind="food"
                      name={food?.name ?? ""}
                      className="student-food-picture"
                    />
                    <div>
                      <h3>{food?.name ?? "食物暂不可用"}</h3>
                      <p>
                        {food
                          ? `${foodStates[food.state]} · ${nutrientNumber(food.per100g.energyKcal, true)} kcal / 100 g`
                          : ""}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={`移除${food?.name ?? "食物"}`}
                      onClick={() =>
                        setEntries((prev) =>
                          prev.filter((e) => e.key !== entry.key),
                        )
                      }
                    >
                      <Trash2 size={17} />
                    </Button>
                  </div>
                  <div className="student-portion">
                    <span>实际吃下</span>
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`${food?.name ?? "食物"}减少25克`}
                        onClick={() =>
                          change(
                            entry.key,
                            String(
                              Math.max(
                                0.01,
                                Math.round(((valid ? grams : 100) - 25) * 100) /
                                  100,
                              ),
                            ),
                          )
                        }
                      >
                        <Minus size={16} />
                      </Button>
                      <label>
                        <Input
                          className="h-11 text-lg md:text-lg"
                          aria-label={`${food?.name ?? "食物"}实际克数`}
                          type="number"
                          inputMode="decimal"
                          required
                          min="0.01"
                          max={10000}
                          step="0.01"
                          value={entry.grams}
                          onChange={(e) => change(entry.key, e.target.value)}
                        />
                        <span>g</span>
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label={`${food?.name ?? "食物"}增加25克`}
                        onClick={() =>
                          change(
                            entry.key,
                            String(
                              Math.min(
                                10000,
                                Math.round(((valid ? grams : 100) + 25) * 100) /
                                  100,
                              ),
                            ),
                          )
                        }
                      >
                        <Plus size={16} />
                      </Button>
                    </div>
                    <strong>
                      {food && valid
                        ? nutrientNumber(
                            (food.per100g.energyKcal * grams) / 100,
                            true,
                          )
                        : "—"}
                      <small> kcal</small>
                    </strong>
                  </div>
                  <details className="student-food-source">
                    <summary>查看营养与来源</summary>
                    <p>
                      每100g：蛋白质 {nutrientNumber(food?.per100g.proteinG)}g ·
                      碳水 {nutrientNumber(food?.per100g.carbohydrateG)}g · 脂肪{" "}
                      {nutrientNumber(food?.per100g.fatG)}g
                    </p>
                    <p>{food?.source}</p>
                  </details>
                </section>
              );
            })}
          </div>
          {!!entries.length && (
            <Button
              type="button"
              variant="outline"
              className="student-add-food"
              disabled={entries.length >= 50}
              onClick={() => setPicker(true)}
            >
              <Plus size={18} />
              {entries.length >= 50 ? "已添加50种食物" : "再加一种食物"}
            </Button>
          )}
        </fieldset>
      </form>
      <footer className="student-meal-save">
        <div>
          <span>本餐预览 · {entries.length} 种食物</span>
          <strong>
            {nutrientNumber(total?.energyKcal, true)}
            <small> kcal</small>
          </strong>
        </div>
        <Button
          form={formId}
          type="submit"
          className="student-primary"
          disabled={busy || disabled || stale || !total || !name.trim()}
        >
          {busy
            ? "正在保存…"
            : !entries.length
              ? "添加食物后保存"
              : !total
                ? "先补全每项克数"
                : "保存这餐"}
          <Check size={18} />
        </Button>
      </footer>
      <FoodPickerDialog
        open={picker}
        onOpenChange={(open) => {
          if (!busy) setPicker(open);
        }}
        disabled={busy || entries.length >= 50}
        purpose="actual"
        onSelect={choose}
      />
      <Dialog open={replace} onOpenChange={setReplace}>
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>用推荐食物替换当前内容？</DialogTitle>
            <DialogDescription>你可以在带入后继续修改克数。</DialogDescription>
          </DialogHeader>
          <Button type="button" className="student-primary" onClick={bringPlan}>
            带入推荐食物
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setReplace(false)}
          >
            保留当前内容
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
