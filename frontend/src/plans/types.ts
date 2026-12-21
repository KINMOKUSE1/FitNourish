import type { components } from "../api.generated";
import { normalizeNutrition } from "./nutrition-types";
export type Draft = components["schemas"]["DraftView"];
export function normalizePlan(draft: Draft) {
  return draft.kind === "training"
    ? normalize(draft.content)
    : normalizeNutrition(draft.content);
}
export type Template = components["schemas"]["TemplateView"];
export type Preview = components["schemas"]["PreviewView"];
export type Version = components["schemas"]["VersionView"];
export type Exercise = components["schemas"]["ExerciseView"];
export type Target = {
  kg: number | null;
  reps: number | null;
  seconds: number | null;
  restSeconds: number;
};
export type Entry = {
  id: string;
  exerciseVersionId: string | null;
  sets: Target[];
};
export type Session = {
  id: string;
  day: string | null;
  title: string;
  exercises: Entry[];
};
export type Content = { sessions: Session[] };
export const emptyTarget = (): Target => ({
  kg: null,
  reps: null,
  seconds: null,
  restSeconds: 60,
});
export const emptyEntry = (): Entry => ({
  id: crypto.randomUUID(),
  exerciseVersionId: null,
  sets: [emptyTarget()],
});
export function entries(
  input: components["schemas"]["AssignedExercise"][] = [],
): Entry[] {
  return input.map((e) => ({
    id: e.id ?? crypto.randomUUID(),
    exerciseVersionId: e.exerciseVersionId ?? null,
    sets: (e.sets ?? []).map((s) => ({
      kg: s.kg ?? null,
      reps: s.reps ?? null,
      seconds: s.seconds ?? null,
      restSeconds: s.restSeconds,
    })),
  }));
}
export function normalize(
  content?: components["schemas"]["TrainingContent"],
): Content {
  return {
    sessions: (content?.sessions ?? []).map((s) => ({
      id: s.id ?? crypto.randomUUID(),
      day: s.day ?? null,
      title: s.title,
      exercises: entries(s.exercises),
    })),
  };
}
export function businessToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function addDays(day: string, count: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
export function weekStart(day: string) {
  const date = new Date(day + "T12:00:00Z");
  return addDays(day, -((date.getUTCDay() + 6) % 7));
}
export function move<T>(items: T[], index: number, direction: number) {
  const result = [...items];
  [result[index], result[index + direction]] = [
    result[index + direction],
    result[index],
  ];
  return result;
}
