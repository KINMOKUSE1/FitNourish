import { queryOptions, infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const mealsQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
) =>
  infiniteQueryOptions({
    queryKey: ["meals", actor, studentId, relationshipId ?? "self"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/meals", {
          signal,
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export const nutritionDayQuery = (
  actor: string,
  studentId: string,
  day: string,
  relationshipId?: string,
) =>
  queryOptions({
    queryKey: [
      "nutrition-day",
      actor,
      studentId,
      relationshipId ?? "self",
      day,
    ],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/nutrition-days/{day}", {
          signal,
          params: { path: { studentId, day }, query: { relationshipId } },
        }),
      ),
  });
