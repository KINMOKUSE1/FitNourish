import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
export const studentRelationshipsQuery = (actor: string) =>
  infiniteQueryOptions({
    queryKey: ["student-relationships", actor],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/relationships", {
          signal,
          params: { query: { cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export const currentCoachQuery = (actor: string) =>
  queryOptions({
    queryKey: ["student-current-coach", actor],
    staleTime: 30000,
    queryFn: async ({ signal }) => {
      let cursor: string | undefined;
      do {
        const page = checked(
          await api.GET("/api/v1/relationships", {
            signal,
            params: { query: { cursor } },
          }),
        );
        const current = page.items.find((r) => !r.endedAt);
        if (current) return current;
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      return null;
    },
  });
