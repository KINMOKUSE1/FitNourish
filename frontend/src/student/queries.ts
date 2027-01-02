import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const studentCalendarQuery = (actor: string, from: string, to: string) =>
  queryOptions({
    queryKey: ["calendar", actor, actor, undefined, from, to],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          signal,
          params: { path: { studentId: actor }, query: { from, to } },
        }),
      ),
  });

export const studentDayQuery = (actor: string, day: string) =>
  studentCalendarQuery(actor, day, day);
