import { infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";
import type { Item, Kind } from "./types";
export type CatalogFilters = { search: string; first: string; second: string };
export const emptyCatalogFilters: CatalogFilters = {
  search: "",
  first: "",
  second: "",
};
export const catalogQuery = (
  actor: string,
  kind: Kind,
  filters: CatalogFilters,
) =>
  infiniteQueryOptions({
    queryKey: ["student-catalog", actor, kind, filters],
    initialPageParam: null as string | null,
    queryFn: async ({
      pageParam,
      signal,
    }): Promise<{ items: Item[]; nextCursor: string | null }> => {
      const common = { search: filters.search, cursor: pageParam ?? undefined };
      return kind === "exercises"
        ? checked(
            await api.GET("/api/v1/library/exercises", {
              signal,
              params: {
                query: {
                  ...common,
                  bodyPart: filters.first,
                  equipment: filters.second,
                },
              },
            }),
          )
        : checked(
            await api.GET("/api/v1/library/foods", {
              signal,
              params: {
                query: {
                  ...common,
                  category: filters.first,
                  state: filters.second,
                },
              },
            }),
          );
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
