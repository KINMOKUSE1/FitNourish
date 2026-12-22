import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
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
