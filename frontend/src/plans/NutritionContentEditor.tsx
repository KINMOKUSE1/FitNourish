import { useState } from "react";
import {
  Plus,
  Copy,
  Trash2,
  Utensils,
  MoreHorizontal,
  CalendarDays,
  Sunrise,
  Sun,
  Moon,
  Flame,
  Dna,
  Droplet,
  Wheat,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../ui";
import { Input as Control } from "../../preview/ui/input";
import { ScrollArea } from "../../preview/ui/scroll-area";
import { Progress } from "../../preview/ui/progress";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "../../preview/ui/dropdown-menu";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import { assetFor } from "../library/LibraryBrowse";
import { addDays } from "./types";
import { FoodPickerDialog } from "./FoodPickerDialog";
import {
  emptyTargets,
  foodStates,
  formatted,
  nutrientLabels,
  type Food,
  type Meal,
  type NutritionContent,
  type Targets,
} from "./nutrition-types";

const nutrientIcons = {
  energyKcal: Flame,
  proteinG: Dna,
  fatG: Droplet,
  carbohydrateG: Wheat,
};
const mealIcons: Record<string, typeof Sunrise> = {
  早餐: Sunrise,
  午餐: Sun,
  晚餐: Moon,
};
const targetKeys = Object.keys(nutrientLabels) as (keyof Targets)[];

export function NutritionContentEditor({
  value,
  onChange,
  references,
  day,
  endDay,
  disabled = false,
  onCopyDay,
}: {
  value: NutritionContent;
  onChange: (value: NutritionContent) => void;
  references: Food[];
  day: string;
  endDay?: string;
  disabled?: boolean;
  onCopyDay?: (day: string) => void;
}) {
  const [active, setActive] = useState(value.days[0]?.id ?? "");
  const [pickedFoods, setPickedFoods] = useState<Record<string, Food>>({});
  const [picker, setPicker] = useState<{
    mealId: string;
    itemId?: string;
  } | null>(null);
  const date = value.days.find((item) => item.id === active) ?? value.days[0];
  const foods = Object.fromEntries(
    [...references, ...Object.values(pickedFoods)].map((food) => [
      food.versionId,
      food,
    ]),
  );
  const replace = (changed: Partial<NutritionContent["days"][number]>) => {
    if (date)
      onChange({
        days: value.days.map((item) =>
          item.id === date.id ? { ...item, ...changed } : item,
        ),
      });
  };
  const updateMeal = (id: string, changed: Partial<Meal>) => {
    if (date)
      replace({
        meals: date.meals.map((meal) =>
          meal.id === id ? { ...meal, ...changed } : meal,
        ),
      });
  };
  function nextDate() {
    const dates = new Set(value.days.map((item) => item.day));
    let next = day;
    while (dates.has(next)) next = addDays(next, 1);
    return next;
  }
  const next = nextDate();
  const canAdd = value.days.length < 91 && (!endDay || next <= endDay);
  function addDay() {
    if (!canAdd) return;
    const added = {
      id: crypto.randomUUID(),
      day: next,
      targets: emptyTargets(),
      meals: ["早餐", "午餐", "晚餐"].map((name) => ({
        id: crypto.randomUUID(),
        name,
        items: [],
      })),
    };
    onChange({ days: [...value.days, added] });
    setActive(added.id);
  }
  function mealTotals(meal: Meal): Targets {
    if (
      !meal.items.length ||
      meal.items.some(
        (item) =>
          !item.foodVersionId ||
          !foods[item.foodVersionId] ||
          item.grams == null,
      )
    )
      return emptyTargets();
    return Object.fromEntries(
      targetKeys.map((key) => [
        key,
        meal.items.reduce(
          (total, item) =>
            total + (foods[item.foodVersionId!][key] * item.grams!) / 100,
          0,
        ),
      ]),
    ) as Targets;
  }
  const totals =
    date?.meals.filter((meal) => meal.items.length > 0).map(mealTotals) ?? [];
  const planned = Object.fromEntries(
    targetKeys.map((key) => [
      key,
      !totals.length || totals.some((total) => total[key] == null)
        ? null
        : totals.reduce((sum, total) => sum + total[key]!, 0),
    ]),
  ) as Targets;
  return (
    <>
      <fieldset
        className="draft-training-workspace nutrition-workspace"
        disabled={disabled}
      >
        <legend className="sr-only">每日营养编排</legend>
        <aside className="draft-session-sidebar">
          <header>
            <CalendarDays size={16} />
            <strong>营养安排</strong>
            <span>{value.days.length} 天</span>
          </header>
          <ScrollArea className="min-h-0 flex-1">
            <nav className="draft-session-list" aria-label="营养日期">
              {value.days.map((item, index) => (
                <Button
                  type="button"
                  key={item.id}
                  variant="ghost"
                  className="h-auto w-full justify-start whitespace-normal rounded-md px-3 py-3 text-left"
                  aria-pressed={date?.id === item.id}
                  onClick={() => {
                    setActive(item.id);
                    setPicker(null);
                  }}
                >
                  <span className="draft-session-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <strong>{item.day || "未设日期"}</strong>
                    <small>
                      {item.meals.length} 餐 ·{" "}
                      {item.meals.reduce(
                        (sum, meal) => sum + meal.items.length,
                        0,
                      )}{" "}
                      项食物
                    </small>
                  </span>
                </Button>
              ))}
            </nav>
          </ScrollArea>
          <div className="draft-session-add">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={!canAdd}
              title={
                !canAdd ? "计划内日期已安排，可在计划设置中延长日期" : undefined
              }
              onClick={addDay}
            >
              <Plus />
              添加一天
            </Button>
            {date?.day && onCopyDay && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => onCopyDay(date.day!)}
              >
                <Copy />
                复制这一天
              </Button>
            )}
          </div>
        </aside>
        <div className="draft-session-canvas">
          {date ? (
            <>
              <header className="nutrition-day-heading">
                <div>
                  <strong>每日目标与餐次</strong>
                  <span>{date.meals.length} 餐</span>
                </div>
                <Input
                  id={`nutrition-date-${date.id}`}
                  label="营养安排日期"
                  type="date"
                  value={date.day ?? ""}
                  onChange={(e) => replace({ day: e.target.value || null })}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      disabled={disabled}
                      aria-label="营养日操作"
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {date.day && onCopyDay && (
                      <DropdownMenuItem
                        disabled={disabled}
                        onSelect={() => onCopyDay(date.day!)}
                      >
                        <Copy />
                        复制到其他日期
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={disabled}
                      onSelect={() => {
                        setPicker(null);
                        onChange({
                          days: value.days.filter(
                            (item) => item.id !== date.id,
                          ),
                        });
                      }}
                    >
                      <Trash2 />
                      移除这一天
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </header>
              <ScrollArea className="min-h-0 flex-1">
                <div className="nutrition-day-content">
                  <section
                    className="nutrition-targets"
                    aria-label="每日营养目标"
                  >
                    {targetKeys.map((key) => {
                      const Icon = nutrientIcons[key];
                      const target = date.targets[key];
                      const actual = planned[key];
                      return (
                        <div key={key}>
                          <label htmlFor={`nutrition-target-${date.id}-${key}`}>
                            <Icon size={15} />
                            {nutrientLabels[key]}
                          </label>
                          <Control
                            id={`nutrition-target-${date.id}-${key}`}
                            type="number"
                            min={0}
                            max={key === "energyKcal" ? 100000 : 10000}
                            step="0.0001"
                            value={target ?? ""}
                            placeholder="设置目标"
                            onChange={(e) =>
                              replace({
                                targets: {
                                  ...date.targets,
                                  [key]:
                                    e.target.value === ""
                                      ? null
                                      : e.target.valueAsNumber,
                                },
                              })
                            }
                          />
                          <span>
                            已安排{" "}
                            {actual == null
                              ? "—"
                              : formatted(actual, key === "energyKcal")}
                            {actual == null
                              ? ""
                              : key === "energyKcal"
                                ? " kcal"
                                : " g"}
                          </span>
                          {target != null && target > 0 && actual != null && (
                            <Progress
                              value={Math.min(100, (actual / target) * 100)}
                              className="h-1"
                            />
                          )}
                        </div>
                      );
                    })}
                  </section>
                  <section
                    className="nutrition-meals"
                    aria-labelledby="nutrition-meals-heading"
                  >
                    <header>
                      <h2 id="nutrition-meals-heading">餐次与食物</h2>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={date.meals.length >= 12}
                        onClick={() =>
                          replace({
                            meals: [
                              ...date.meals,
                              {
                                id: crypto.randomUUID(),
                                name:
                                  ["早餐", "午餐", "晚餐"].find(
                                    (name) =>
                                      !date.meals.some(
                                        (meal) => meal.name === name,
                                      ),
                                  ) ??
                                  `加餐 ${Math.max(1, date.meals.length - 2)}`,
                                items: [],
                              },
                            ],
                          })
                        }
                      >
                        <Plus />
                        添加餐次
                      </Button>
                    </header>
                    {date.meals.map((meal, index) => {
                      const Icon = mealIcons[meal.name] ?? Utensils;
                      const total = mealTotals(meal);
                      return (
                        <section
                          key={meal.id}
                          className="nutrition-meal-card"
                          aria-label={meal.name || `第 ${index + 1} 餐`}
                        >
                          <header>
                            <Icon size={18} />
                            <Control
                              aria-label="餐次名称"
                              value={meal.name}
                              maxLength={200}
                              className="h-8 min-w-0 flex-1 border-transparent bg-transparent font-medium shadow-none focus-visible:border-input"
                              onChange={(e) =>
                                updateMeal(meal.id, { name: e.target.value })
                              }
                            />
                            <span>
                              {total.energyKcal == null
                                ? ""
                                : `${formatted(total.energyKcal, true)} kcal`}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`移除${meal.name || "餐次"}`}
                              onClick={() =>
                                replace({
                                  meals: date.meals.filter(
                                    (item) => item.id !== meal.id,
                                  ),
                                })
                              }
                            >
                              <Trash2 size={16} />
                            </Button>
                          </header>
                          {meal.items.length ? (
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>食物</TableHead>
                                  <TableHead className="w-28">
                                    份量（g）
                                  </TableHead>
                                  <TableHead className="text-right">
                                    能量
                                  </TableHead>
                                  <TableHead className="text-right">
                                    蛋白质
                                  </TableHead>
                                  <TableHead className="text-right">
                                    脂肪
                                  </TableHead>
                                  <TableHead className="text-right">
                                    碳水
                                  </TableHead>
                                  <TableHead className="w-10">
                                    <span className="sr-only">操作</span>
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {meal.items.map((item) => {
                                  const food = item.foodVersionId
                                    ? foods[item.foodVersionId]
                                    : undefined;
                                  const image = food
                                    ? assetFor(food.name)?.images[0]
                                    : undefined;
                                  return (
                                    <TableRow key={item.id}>
                                      <TableCell>
                                        <button
                                          type="button"
                                          className="nutrition-food-button"
                                          onClick={() =>
                                            setPicker({
                                              mealId: meal.id,
                                              itemId: item.id,
                                            })
                                          }
                                        >
                                          <span className="nutrition-food-thumb">
                                            {image ? (
                                              <img src={image} alt="" />
                                            ) : (
                                              <Utensils size={17} />
                                            )}
                                          </span>
                                          <span>
                                            <strong>
                                              {food?.name || "选择食物"}
                                            </strong>
                                            <small>
                                              {food
                                                ? foodStates[food.state]
                                                : "点击添加或替换"}
                                            </small>
                                          </span>
                                        </button>
                                      </TableCell>
                                      <TableCell>
                                        <Control
                                          aria-label={`${food?.name || "食物"}份量（g）`}
                                          type="number"
                                          min="0.01"
                                          max="10000"
                                          step="0.01"
                                          value={item.grams ?? ""}
                                          className="h-8"
                                          placeholder="克数"
                                          onChange={(e) =>
                                            updateMeal(meal.id, {
                                              items: meal.items.map(
                                                (current) =>
                                                  current.id === item.id
                                                    ? {
                                                        ...current,
                                                        grams:
                                                          e.target.value === ""
                                                            ? null
                                                            : e.target
                                                                .valueAsNumber,
                                                      }
                                                    : current,
                                              ),
                                            })
                                          }
                                        />
                                      </TableCell>
                                      {targetKeys.map((key) => (
                                        <TableCell
                                          className="text-right tabular-nums"
                                          key={key}
                                        >
                                          {food && item.grams != null
                                            ? formatted(
                                                (food[key] * item.grams) / 100,
                                                key === "energyKcal",
                                              ) +
                                              (key === "energyKcal"
                                                ? " kcal"
                                                : " g")
                                            : "—"}
                                        </TableCell>
                                      ))}
                                      <TableCell>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-sm"
                                          aria-label={`移除${food?.name || "食物"}`}
                                          onClick={() =>
                                            updateMeal(meal.id, {
                                              items: meal.items.filter(
                                                (current) =>
                                                  current.id !== item.id,
                                              ),
                                            })
                                          }
                                        >
                                          <Trash2 size={15} />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          ) : (
                            <div className="nutrition-meal-empty">
                              <span>添加这一餐的食物与份量</span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setPicker({ mealId: meal.id })}
                              >
                                <Plus />
                                添加食物
                              </Button>
                            </div>
                          )}
                          {meal.items.length > 0 && (
                            <div className="nutrition-meal-add">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={meal.items.length >= 50}
                                onClick={() => setPicker({ mealId: meal.id })}
                              >
                                <Plus />
                                添加食物
                              </Button>
                            </div>
                          )}
                        </section>
                      );
                    })}
                    {!date.meals.length && (
                      <div className="nutrition-meal-empty">
                        还没有餐次，点击上方“添加餐次”开始编排。
                      </div>
                    )}
                  </section>
                </div>
              </ScrollArea>
            </>
          ) : (
            <div className="draft-empty-workspace">
              <Utensils size={36} strokeWidth={1.5} />
              <h2>安排第一天的饮食</h2>
              <p className="nutrition-empty-caption">
                添加日期后，设置每日目标并编排三餐。
              </p>
              <Button type="button" disabled={!canAdd} onClick={addDay}>
                <Plus />
                添加一天
              </Button>
            </div>
          )}
        </div>
      </fieldset>
      <FoodPickerDialog
        open={Boolean(picker)}
        disabled={disabled}
        onOpenChange={(open) => {
          if (!open) setPicker(null);
        }}
        onSelect={(food) => {
          if (!date || !picker || disabled) return;
          const meal = date.meals.find((item) => item.id === picker.mealId);
          if (!meal) return;
          setPickedFoods((current) => ({ ...current, [food.versionId]: food }));
          const items = picker.itemId
            ? meal.items.map((item) =>
                item.id === picker.itemId
                  ? { ...item, foodVersionId: food.versionId }
                  : item,
              )
            : [
                ...meal.items,
                {
                  id: crypto.randomUUID(),
                  foodVersionId: food.versionId,
                  grams: 100,
                },
              ];
          updateMeal(meal.id, { items });
          setPicker(null);
        }}
      />
    </>
  );
}
