import type { components } from "../api.generated";
export type Exercise = components["schemas"]["ExerciseView"];
export type Food = components["schemas"]["FoodView"];
export type Item = Exercise | Food;
export type Kind = "exercises" | "foods";
export const kinds = {
  weighted_reps: "负重次数",
  bodyweight_reps: "徒手次数",
  timed: "计时",
};
export const states = { raw: "生", cooked: "熟", ready_to_eat: "即食" };
