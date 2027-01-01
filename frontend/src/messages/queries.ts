import { infiniteQueryOptions } from "@tanstack/react-query";
import { api } from "../api";
import { checked } from "../requests";

export type ConversationKind = "private" | "feedback";

export const inboxQuery = (actor: string, kind?: ConversationKind) =>
  infiniteQueryOptions({
    queryKey: ["inbox", actor, kind ?? "all"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/conversations", {
          signal,
          params: { query: { cursor: pageParam ?? undefined, kind } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
export const messagesQuery = (actor: string, conversationId: string) =>
  infiniteQueryOptions({
    queryKey: ["messages", actor, conversationId],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/conversations/{conversationId}/messages", {
          signal,
          params: {
            path: { conversationId },
            query: { afterSeq: pageParam, limit: 100 },
          },
        }),
      ),
    getNextPageParam: (page) => (page.hasMore ? page.nextAfterSeq : undefined),
  });
export const pollWhenVisible = () =>
  document.visibilityState === "hidden" ? false : 5000;
