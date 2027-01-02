import type { components } from "../api.generated";
export type Food = components["schemas"]["FoodView"];
export type Targets = {
  energyKcal: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbohydrateG: number | null;
};
export type FoodItem = {
  id: string;
  foodVersionId: string | null;
  grams: number | null;
};
export type Meal = { id: string; name: string; items: FoodItem[] };
export type NutritionDay = {
  id: string;
  day: string | null;
  targets: Targets;
  meals: Meal[];
};
export type NutritionContent = { days: NutritionDay[] };
export const nutrientLabels = {
  energyKcal: "能量（kcal）",
  proteinG: "蛋白质（g）",
  fatG: "脂肪（g）",
  carbohydrateG: "碳水化合物（g）",
};
export const foodStates = { raw: "生", cooked: "熟", ready_to_eat: "即食" };
export const emptyTargets = (): Targets => ({
  energyKcal: null,
  proteinG: null,
  fatG: null,
  carbohydrateG: null,
});
export function normalizeNutrition(
  content?: components["schemas"]["NutritionContent"],
): NutritionContent {
  return {
    days: (content?.days ?? []).map((day) => ({
      id: day.id ?? crypto.randomUUID(),
      day: day.day ?? null,
      targets: { ...emptyTargets(), ...day.targets },
      meals: (day.meals ?? []).map((meal) => ({
        id: meal.id ?? crypto.randomUUID(),
        name: meal.name,
        items: (meal.items ?? []).map((item) => ({
          id: item.id ?? crypto.randomUUID(),
          foodVersionId: item.foodVersionId ?? null,
          grams: item.grams ?? null,
        })),
      })),
    })),
  };
}
export function formatted(value: number | null | undefined, energy = false) {
  return value == null
    ? "暂无"
    : value.toLocaleString("zh-CN", { maximumFractionDigits: energy ? 0 : 1 });
}
