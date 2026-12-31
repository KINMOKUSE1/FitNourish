import { useEffect, useId, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import { api, type Identity } from "../api";
import {
  ApiFailure,
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { Button } from "../ui";
import { messagesQuery, pollWhenVisible } from "./queries";
import { conversationDestination } from "./links";

export function Thread({ conversationId }: { conversationId: string }) {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    fieldId = useId();
  const query = useInfiniteQuery({
    ...messagesQuery(me.id, conversationId),
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [readError, setReadError] = useState<unknown>();
  const [readNonce, setReadNonce] = useState(0),
    [blocked, setBlocked] = useState(false);
  const attempt = useRef({ body: "", id: "" }),
    readThrough = useRef(0);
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
  }, [conversationId, lastSeen, hidden, cache, me.id, readNonce]);
  return (
    <section
      aria-label={conversation?.kind === "feedback" ? "记录反馈" : "私聊会话"}
    >
      <ErrorNotice error={query.error ?? error ?? readError} />
      <Button
        className="quiet refresh-thread"
        onClick={() => void query.refetch()}
      >
        刷新消息
      </Button>
      {Boolean(readError) && (
        <Button
          onClick={() => {
            readThrough.current = 0;
            setReadNonce((value) => value + 1);
          }}
        >
          重试标记已读
        </Button>
      )}
      {!hidden && conversation && (
        <>
          <h2>
            {conversation.kind === "feedback"
              ? `记录反馈：${conversation.recordLabel ?? "记录"}`
              : `${me.role === "coach" ? conversation.studentName : conversation.coachName}的私聊`}
          </h2>
          {conversation.recordRemoved && <p>记录已移除，已有反馈保留。</p>}
          {(!conversation.writable || blocked) && (
            <p>关系已结束，此会话只读。</p>
          )}
          <p>
            <Link to={`/${me.role}/messages`}>返回消息收件箱</Link>
          </p>
          {conversation.kind === "feedback" && !conversation.recordRemoved && (
            <p>
              <Link to={conversationDestination(me.role, conversation)}>
                返回原记录
              </Link>
            </p>
          )}
          {messages.length === 0 && <p>还没有消息。</p>}
          <ol aria-label="消息记录">
            {messages.map((message) => (
              <li
                key={message.id}
                className={message.authorRole === me.role ? "mine" : undefined}
              >
                <p>
                  {message.authorRole === "coach" ? "教练" : "学员"} ·{" "}
                  {new Date(message.createdAt).toLocaleString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                  })}
                </p>
                <p className="whitespace-pre-wrap break-words">
                  {message.body}
                </p>
              </li>
            ))}
          </ol>
          {query.hasNextPage && (
            <Button
              className="secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              载入更多消息
            </Button>
          )}
          <form
            className="compose"
            onSubmit={async (event) => {
              event.preventDefault();
              const body = text.trim();
              if (!body) return;
              setBusy(true);
              setError(undefined);
              if (attempt.current.body !== body)
                attempt.current = { body, id: crypto.randomUUID() };
              try {
                checked(
                  await api.POST(
                    "/api/v1/conversations/{conversationId}/messages",
                    {
                      params: {
                        path: { conversationId },
                        header: { "X-FitNourish-Request": "web" },
                      },
                      body: { clientMessageId: attempt.current.id, body },
                    },
                  ),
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
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy || !conversation.writable || blocked}>
              <label htmlFor={fieldId}>消息内容</label>
              <textarea
                onKeyDown={(event) => {
                  if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key === "Enter" &&
                    !event.nativeEvent.isComposing &&
                    text.trim() &&
                    !busy
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                id={fieldId}
                maxLength={4000}
                value={text}
                onChange={(event) => setText(event.target.value)}
                required
              />
              <Button disabled={!text.trim()}>发送消息</Button>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}
