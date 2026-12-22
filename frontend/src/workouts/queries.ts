import { queryOptions, infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const workoutQuery = (actor: string, workoutId: string) =>
  queryOptions({
    queryKey: ["workout", actor, workoutId],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/workouts/{workoutId}", {
          signal,
          params: { path: { workoutId } },
        }),
      ),
  });
export const workoutsQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
  exerciseId?: string,
) =>
  infiniteQueryOptions({
    queryKey: [
      "workouts",
      actor,
      studentId,
      relationshipId ?? "self",
      exerciseId ?? "all",
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/workouts", {
          signal,
          params: {
            path: { studentId },
            query: {
              relationshipId,
              exerciseId,
              cursor: pageParam ?? undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
