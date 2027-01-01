import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Identity } from "../api";
import {
  ApiFailure,
  checked,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { conversationThreadQuery, pollWhenVisible } from "./queries";

// Shared message transport; role-specific pages provide presentation and draft state.
export function useConversation(
  me: Identity,
  conversationId: string,
  atEnd: boolean,
  draft?: { text: string; setText: (text: string) => void },
) {
  const cache = useQueryClient();
  const options = conversationThreadQuery(
    me.id,
    conversationId,
    me.role === "coach" ? "coach" : "student",
  );
  const query = useInfiniteQuery({
    ...options,
    refetchInterval: pollWhenVisible,
    refetchOnMount: me.role !== "student",
  });
  useRefreshOnFocus(query.refetch);
  const [localText, setLocalText] = useState("");
  const text = draft?.text ?? localText,
    setText = draft?.setText ?? setLocalText;
  const [busy, setBusy] = useState(false);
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
      (me.role === "student" && query.hasNextPage) ||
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
  }, [
    conversationId,
    lastSeen,
    hidden,
    atEnd,
    cache,
    me.id,
    readNonce,
    me.role,
    query.hasNextPage,
  ]);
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
      const sent = checked(
        await api.POST("/api/v1/conversations/{conversationId}/messages", {
          params: {
            path: { conversationId },
            header: { "X-FitNourish-Request": "web" },
          },
          body: { clientMessageId: attempt.current.id, body },
        }),
      );
      if (me.role === "student")
        cache.setQueryData<typeof query.data>(options.queryKey, (current) => {
          const last = current?.pages.at(-1);
          // Only append a contiguous, server-confirmed message; gaps stay paginated.
          if (
            !current ||
            !last ||
            last.hasMore ||
            sent.seq !== last.nextAfterSeq + 1
          )
            return current;
          return {
            ...current,
            pages: current.pages.map((page, index) => ({
              ...page,
              conversation: {
                ...page.conversation,
                lastSeq: sent.seq,
                lastMessage: sent,
              },
              ...(index === current.pages.length - 1
                ? { items: [...page.items, sent], nextAfterSeq: sent.seq }
                : {}),
            })),
          };
        });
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
