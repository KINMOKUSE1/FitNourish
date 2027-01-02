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

// Latest-first window, with earlier pages available through the existing afterSeq API.
export const conversationThreadQuery = (
  actor: string,
  conversationId: string,
  role: "coach" | "student",
) =>
  infiniteQueryOptions({
    queryKey: [
      role === "coach" ? "coach-message-thread" : "student-message-thread",
      actor,
      conversationId,
    ],
    initialPageParam: { after: 0, latest: true },
    queryFn: async ({ pageParam, signal }) => {
      const load = async (after: number) =>
        checked(
          await api.GET("/api/v1/conversations/{conversationId}/messages", {
            signal,
            params: {
              path: { conversationId },
              query: { afterSeq: after, limit: 100 },
            },
          }),
        );
      let after = pageParam.after;
      let page = await load(after);
      if (pageParam.latest && page.conversation.lastSeq > 100) {
        after = page.conversation.lastSeq - 100;
        page = await load(after);
      }
      return { ...page, startAfter: after };
    },
    getPreviousPageParam: (page) =>
      page.startAfter > 0
        ? { after: Math.max(0, page.startAfter - 100), latest: false }
        : undefined,
    getNextPageParam: (page) =>
      page.hasMore ? { after: page.nextAfterSeq, latest: false } : undefined,
  });
