import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const studentDayQuery = (actor: string, day: string) =>
  queryOptions({
    queryKey: ["calendar", actor, actor, undefined, day, day],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          signal,
          params: { path: { studentId: actor }, query: { from: day, to: day } },
        }),
      ),
  });
