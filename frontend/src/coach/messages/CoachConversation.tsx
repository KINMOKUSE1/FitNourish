import {
  Fragment,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useLoaderData, Link } from "react-router";
import {
  ArrowDown,
  ArrowUpRight,
  LoaderCircle,
  LockKeyhole,
  MessageSquareText,
  Send,
  UserRound,
} from "lucide-react";
import type { Identity } from "../../api";
import { ErrorNotice } from "../../requests";
import { Button } from "../../../preview/ui/button";
import { Avatar, AvatarFallback } from "../../../preview/ui/avatar";
import {
  MessageGroup,
  Message,
  MessageContent,
} from "../../../preview/ui/message";
import { Bubble, BubbleContent } from "../../../preview/ui/bubble";
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
} from "../../../preview/ui/input-group";
import { ScrollArea } from "../../../preview/ui/scroll-area";
import { Skeleton } from "../../../preview/ui/skeleton";
import { useCoachConversation } from "./useCoachConversation";
import { RecordContext } from "./RecordContext";
import { businessToday } from "../../business-time";

const dayKey = (date: string) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
const clock = (date: string) =>
  new Date(date).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
  });
export function CoachConversation({
  conversationId,
  inDrawer = false,
  onRecordNavigate,
}: {
  conversationId: string;
  inDrawer?: boolean;
  onRecordNavigate?: () => void;
}) {
  const me = useLoaderData<Identity>(),
    fieldId = useId();
  const [atEnd, setAtEnd] = useState(true);
  const thread = useCoachConversation(me, conversationId, atEnd);
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    form = useRef<HTMLFormElement>(null);
  const previousSeq = useRef(0),
    following = useRef(true);
  const viewport = useCallback(
    () =>
      root.current?.querySelector<HTMLElement>(
        '[data-slot="scroll-area-viewport"]',
      ),
    [],
  );
  const jump = useCallback(() => {
    const view = viewport();
    if (view) view.scrollTop = view.scrollHeight;
    following.current = true;
    setAtEnd(true);
  }, [viewport]);
  useLayoutEffect(() => {
    if (!thread.lastSeen || previousSeq.current === thread.lastSeen) return;
    if (
      !previousSeq.current ||
      following.current ||
      thread.messages.at(-1)?.senderId === me.id
    )
      jump();
    previousSeq.current = thread.lastSeen;
  }, [thread.lastSeen, thread.messages, me.id, jump]);
  useLayoutEffect(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height =
      Math.min(120, Math.max(44, input.current.scrollHeight)) + "px";
  }, [thread.text]);
  const conversation = thread.conversation;
  const groups: {
    day: string;
    role: "coach" | "student";
    items: typeof thread.messages;
  }[] = [];
  for (const message of thread.messages) {
    const last = groups.at(-1);
    if (
      last &&
      last.role === message.authorRole &&
      last.day === dayKey(message.createdAt) &&
      Date.parse(message.createdAt) - Date.parse(last.items.at(-1)!.createdAt) <
        180000
    )
      last.items.push(message);
    else
      groups.push({
        day: dayKey(message.createdAt),
        role: message.authorRole,
        items: [message],
      });
  }
  if (thread.hidden)
    return (
      <div className="message-access-error">
        <ErrorNotice error={thread.error ?? thread.readError} />
      </div>
    );
  if (!conversation)
    return (
      <div className="message-loading">
        <ErrorNotice error={thread.error} />
        {thread.error ? (
          <Button variant="outline" onClick={() => void thread.query.refetch()}>
            重新载入
          </Button>
        ) : (
          <>
            <Skeleton className="h-12 w-60" />
            <Skeleton className="h-20 w-4/5" />
          </>
        )}
      </div>
    );
  return (
    <section
      className={"coach-conversation" + (inDrawer ? " chat-in-drawer" : "")}
      aria-label={
        conversation.studentName +
        "的" +
        (conversation.kind === "private" ? "私聊" : "记录评论")
      }
    >
      <header className="chat-person-heading">
        <Avatar className="size-9">
          <AvatarFallback>
            {conversation.studentName.slice(0, 1)}
          </AvatarFallback>
        </Avatar>
        <div>
          <h2>{conversation.studentName}</h2>
          <span>
            {conversation.kind === "private"
              ? "私聊"
              : conversation.workoutLogId
                ? "训练评论"
                : "饮食评论"}
          </span>
        </div>
        <div className="chat-person-actions">
          {!thread.writable && (
            <span>
              <LockKeyhole size={13} aria-hidden="true" />
              只读
            </span>
          )}
          {inDrawer && (
            <Button asChild variant="ghost" size="icon-sm">
              <Link
                to={
                  "/coach/conversations/" +
                  conversation.id +
                  "?kind=" +
                  conversation.kind
                }
                title="在消息中心打开"
                aria-label="在消息中心打开此评论"
              >
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          )}
          {thread.writable && (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
            >
              <Link
                title="查看学员档案"
                aria-label="查看学员档案"
                to={
                  "/coach/students/" +
                  conversation.studentId +
                  "/profile?relationshipId=" +
                  conversation.relationshipId
                }
              >
                <UserRound aria-hidden="true" />
                学员档案
              </Link>
            </Button>
          )}
        </div>
      </header>
      {conversation.kind === "feedback" && (
        <RecordContext
          actor={me.id}
          conversation={conversation}
          onNavigate={onRecordNavigate}
        />
      )}
      <div className="chat-messages-container">
        <ScrollArea
          ref={root}
          className="message-scroll-area"
          onScrollCapture={(event) => {
            const view = event.target as HTMLElement;
            if (view.dataset.slot !== "scroll-area-viewport") return;
            const bottom =
              view.scrollHeight - view.clientHeight - view.scrollTop < 48;
            following.current = bottom;
            setAtEnd(bottom);
          }}
        >
          <div
            className="chat-timeline"
            role="log"
            aria-label="消息记录"
            aria-live="polite"
            aria-relevant="additions text"
          >
            {thread.query.hasPreviousPage && (
              <Button
                className="chat-history-button"
                variant="ghost"
                size="sm"
                disabled={thread.query.isFetchingPreviousPage}
                onClick={async () => {
                  const view = viewport(),
                    height = view?.scrollHeight ?? 0,
                    top = view?.scrollTop ?? 0;
                  await thread.query.fetchPreviousPage();
                  requestAnimationFrame(() => {
                    if (view) view.scrollTop = top + view.scrollHeight - height;
                  });
                }}
              >
                {thread.query.isFetchingPreviousPage
                  ? "正在载入…"
                  : "更早的消息"}
              </Button>
            )}
            {!thread.messages.length && (
              <div className="chat-empty-thread">
                <MessageSquareText size={28} aria-hidden="true" />
                <span>开始和{conversation.studentName}交流</span>
              </div>
            )}
            <MessageGroup className="gap-2.5">
              {groups.map((group, index) => {
                const first = group.items[0];
                const previous = groups[index - 1];
                const newDay = !previous || previous.day !== group.day;
                const gap = previous
                  ? Date.parse(first.createdAt) -
                    Date.parse(previous.items.at(-1)!.createdAt)
                  : Infinity;
                const showTime = newDay || gap >= 5 * 60 * 1000;
                const dateLabel = new Date(first.createdAt).toLocaleDateString(
                  "zh-CN",
                  {
                    timeZone: "Asia/Shanghai",
                    month: "long",
                    day: "numeric",
                    ...(group.day.slice(0, 4) !== businessToday().slice(0, 4)
                      ? { year: "numeric" as const }
                      : {}),
                  },
                );
                return (
                  <Fragment key={first.id}>
                    {showTime && (
                      <div
                        className={
                          newDay ? "chat-day-divider" : "chat-time-divider"
                        }
                      >
                        <time dateTime={first.createdAt}>
                          {newDay
                            ? (group.day === businessToday() ? "今天 · " : "") +
                              dateLabel +
                              "  "
                            : ""}
                          {clock(first.createdAt)}
                        </time>
                      </div>
                    )}
                    <Message
                      align={group.role === "coach" ? "end" : "start"}
                      data-sender={group.role}
                      className="chat-message-turn"
                    >
                      <MessageContent className="gap-1.5">
                        {group.items.map((message) => (
                          <Bubble
                            key={message.id}
                            variant="secondary"
                            align={group.role === "coach" ? "end" : "start"}
                            className="max-w-[min(78%,620px)]"
                          >
                            <BubbleContent
                              className="rounded-xl px-3 py-2 text-sm leading-relaxed"
                              title={new Date(message.createdAt).toLocaleString(
                                "zh-CN",
                                { timeZone: "Asia/Shanghai" },
                              )}
                            >
                              <span className="sr-only">
                                {group.role === "coach"
                                  ? "你"
                                  : conversation.studentName}
                                ，
                                {new Date(message.createdAt).toLocaleString(
                                  "zh-CN",
                                  { timeZone: "Asia/Shanghai" },
                                )}
                                ：
                              </span>
                              <p className="whitespace-pre-wrap break-words">
                                {message.body}
                              </p>
                            </BubbleContent>
                          </Bubble>
                        ))}
                      </MessageContent>
                    </Message>
                  </Fragment>
                );
              })}
            </MessageGroup>
            {thread.query.hasNextPage && (
              <Button
                variant="ghost"
                size="sm"
                disabled={thread.query.isFetchingNextPage}
                onClick={() => void thread.query.fetchNextPage()}
              >
                继续载入消息
              </Button>
            )}
          </div>
        </ScrollArea>
        {!atEnd && (
          <Button
            className="chat-jump-latest"
            variant="secondary"
            size="sm"
            onClick={jump}
          >
            <ArrowDown aria-hidden="true" />
            回到最新消息
          </Button>
        )}
      </div>
      <div className="chat-composer-area">
        <ErrorNotice error={thread.error ?? thread.readError} />
        {!!thread.readError && (
          <Button size="sm" variant="ghost" onClick={thread.retryRead}>
            重试标记已读
          </Button>
        )}
        {thread.writable ? (
          <form
            ref={form}
            onSubmit={(event) => {
              event.preventDefault();
              following.current = true;
              void thread
                .send()
                .then(() =>
                  requestAnimationFrame(() =>
                    input.current?.focus({ preventScroll: true }),
                  ),
                );
            }}
          >
            <label htmlFor={fieldId} className="sr-only">
              消息内容
            </label>
            <InputGroup>
              <InputGroupTextarea
                id={fieldId}
                ref={input}
                rows={1}
                style={{ minHeight: 44, maxHeight: 120 }}
                placeholder={"发消息给" + conversation.studentName + "…"}
                maxLength={4000}
                value={thread.text}
                disabled={thread.busy}
                onChange={(event) => thread.setText(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    event.nativeEvent.keyCode !== 229
                  ) {
                    event.preventDefault();
                    form.current?.requestSubmit();
                  }
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="submit"
                  variant="default"
                  size="icon-sm"
                  aria-label="发送消息"
                  title="发送消息（Enter）；Shift+Enter 换行"
                  className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  disabled={thread.busy || !thread.text.trim()}
                >
                  {thread.busy ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Send aria-hidden="true" />
                  )}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </form>
        ) : (
          <div className="chat-readonly">
            <LockKeyhole size={14} aria-hidden="true" />
            此会话只读
          </div>
        )}
      </div>
    </section>
  );
}
