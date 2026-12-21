import { infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const photosQuery = (
  actor: string,
  studentId: string,
  relationshipId?: string,
) =>
  infiniteQueryOptions({
    queryKey: ["photos", actor, studentId, relationshipId ?? "self"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/photos", {
          signal,
          params: {
            path: { studentId },
            query: {
              relationshipId,
              cursor: pageParam ?? undefined,
              limit: 30,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
