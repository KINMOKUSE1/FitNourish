import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useNavigate } from "react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import { checked, ErrorNotice, useRequestKey } from "../requests";
import { businessToday } from "../plans/types";
import { targetText, uniformTargets } from "./plan-display";
import { ExercisePicture } from "./ExercisePicture";
type Workout = components["schemas"]["WorkoutView"];
type Actual = components["schemas"]["CalendarWorkoutActual"];
export function WorkoutPreview({
  workout,
  day,
  actual,
  returnTo,
}: {
  workout: Workout;
  day: string;
  actual?: Actual;
  returnTo?: "calendar";
}) {
  const navigate = useNavigate(),
    cache = useQueryClient(),
    me = useLoaderData<Identity>();
  const key = useRequestKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const start = async () => {
    if (busy) return;
    if (actual) {
      navigate(
        `/student/workouts/${actual.id}${returnTo ? `?from=${returnTo}&day=${day}` : ""}`,
      );
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const body = { slotId: workout.id, performedOn: day };
      const record = checked(
        await api.POST("/api/v1/workouts", {
          params: {
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": key.keyFor(body),
            },
          },
          body,
        }),
      );
      void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
      void cache.invalidateQueries({ queryKey: ["workouts", me.id] });
      navigate(
        `/student/workouts/${record.id}${returnTo ? `?from=${returnTo}&day=${day}` : ""}`,
      );
    } catch (e) {
      setError(e);
      if (e instanceof Error)
        void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="student-preview-body">
        {workout.exercises.map((exercise) => {
          const same = uniformTargets(exercise.sets),
            first = exercise.sets[0];
          return (
            <div
              className="student-preview-exercise"
              key={exercise.exerciseOrder}
            >
              <ExercisePicture name={exercise.name} />
              <div>
                <strong>{exercise.name}</strong>
                <p>
                  {exercise.sets.length} 组
                  {same ? ` · ${targetText(first)}` : " · 分组目标"}
                </p>
                {same && <p>组间休息 {first.restSeconds} 秒</p>}
                {!same && (
                  <ol className="student-preview-targets">
                    {exercise.sets.map((set) => (
                      <li key={set.id}>
                        第 {set.setNo} 组 · {targetText(set)} · 休{" "}
                        {set.restSeconds} 秒
                      </li>
                    ))}
                  </ol>
                )}
                {exercise.instructions && <p>{exercise.instructions}</p>}
              </div>
            </div>
          );
        })}
        <ErrorNotice error={error} />
      </div>
      <div className="student-sheet-action">
        <Button
          className="student-primary w-full"
          disabled={busy || (!actual && day > businessToday())}
          onClick={() => void start()}
        >
          {busy
            ? "正在开始…"
            : actual
              ? actual.status === "in_progress"
                ? "继续训练"
                : "查看实际记录"
              : day > businessToday()
                ? "到训练当天再开始"
                : "开始训练"}
          <ArrowRight size={18} />
        </Button>
      </div>
    </>
  );
}
