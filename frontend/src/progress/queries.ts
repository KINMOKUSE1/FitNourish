import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
import type { components } from "../api.generated";

export type WindowDays = components["schemas"]["WindowDays"];
export const progressQuery = (
  actor: string,
  studentId: string,
  days: WindowDays,
  relationshipId?: string,
) =>
  queryOptions({
    queryKey: ["progress", actor, studentId, relationshipId ?? "self", days],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/progress", {
          signal,
          params: { path: { studentId }, query: { days, relationshipId } },
        }),
      ),
  });
