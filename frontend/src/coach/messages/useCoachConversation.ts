import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Identity } from "../../api";
import {
  ApiFailure,
  checked,
  isAccessFailure,
  useRefreshOnFocus,
} from "../../requests";
import { pollWhenVisible } from "../../messages/queries";

// The message-center view reuses the existing API/query contracts. Legacy Thread remains unchanged.
export function useCoachConversation(
  me: Identity,
  conversationId: string,
  atEnd: boolean,
) {
  const cache = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: ["coach-message-thread", me.id, conversationId],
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
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const [text, setText] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(),
    [readError, setReadError] = useState<unknown>();
  const [blocked, setBlocked] = useState(false),
    [readNonce, setReadNonce] = useState(0);
  const attempt = useRef({ body: "", id: "" }),
    readThrough = useRef(0),
    sending = useRef(false);
  const messages = Array.from(
    new Map(
      query.data?.pages
        .flatMap((page) => page.items)
        .map((message) => [message.id, message]),
    ).values(),
  ).sort((a, b) => a.seq - b.seq);
  const conversation = query.data?.pages[0].conversation;
  const lastSeen = messages.at(-1)?.seq ?? 0;
  const hidden = isAccessFailure(query.error ?? error ?? readError);
  useEffect(() => {
    const active = () => {
      if (document.visibilityState !== "hidden")
        setReadNonce((value) => value + 1);
    };
    window.addEventListener("focus", active);
    document.addEventListener("visibilitychange", active);
    return () => {
      window.removeEventListener("focus", active);
      document.removeEventListener("visibilitychange", active);
    };
  }, []);
  useEffect(() => {
    if (
      hidden ||
      !atEnd ||
      !lastSeen ||
      document.visibilityState === "hidden" ||
      readThrough.current >= lastSeen
    )
      return;
    readThrough.current = lastSeen;
    void api
      .PUT("/api/v1/conversations/{conversationId}/read", {
        params: {
          path: { conversationId },
          header: { "X-FitNourish-Request": "web" },
        },
        body: { lastSeq: lastSeen },
      })
      .then((result) => {
        if (result.error) throw new ApiFailure(result.error);
        setReadError(undefined);
        void cache.invalidateQueries({ queryKey: ["inbox", me.id] });
      })
      .catch(setReadError);
  }, [conversationId, lastSeen, hidden, atEnd, cache, me.id, readNonce]);
  const send = async () => {
    const body = text.trim();
    if (
      !body ||
      sending.current ||
      !conversation?.writable ||
      blocked ||
      hidden
    )
      return;
    sending.current = true;
    setBusy(true);
    setError(undefined);
    if (attempt.current.body !== body)
      attempt.current = { body, id: crypto.randomUUID() };
    try {
      checked(
        await api.POST("/api/v1/conversations/{conversationId}/messages", {
          params: {
            path: { conversationId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { clientMessageId: attempt.current.id, body },
        }),
      );
      setText("");
      attempt.current = { body: "", id: "" };
      await query.refetch();
      await cache.invalidateQueries({ queryKey: ["inbox", me.id] });
    } catch (reason) {
      setError(reason);
      if (
        reason instanceof ApiFailure &&
        reason.code === "RELATIONSHIP_ENDED"
      ) {
        setBlocked(true);
        await query.refetch();
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  return {
    query,
    conversation,
    messages,
    lastSeen,
    text,
    setText,
    busy,
    error: query.error ?? error,
    readError,
    hidden,
    writable: !!conversation?.writable && !blocked && !hidden,
    send,
    retryRead: () => {
      readThrough.current = 0;
      setReadNonce((value) => value + 1);
    },
  };
}
