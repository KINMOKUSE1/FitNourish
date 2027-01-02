import type { components } from "../api.generated";
export type RecordingDay = components["schemas"]["NutritionRecordingDay"];
export type MealRecord = components["schemas"]["MealRecordView"];
export type MealSlot = RecordingDay["plannedMeals"][number];
export type Nutrients = components["schemas"]["NutrientValues"];
export type MealEditorState = { slot?: MealSlot; record?: MealRecord };
export type FoodRef = {
  versionId: string;
  name: string;
  state: components["schemas"]["FoodView"]["state"];
  per100g: Nutrients;
  source: string;
};
