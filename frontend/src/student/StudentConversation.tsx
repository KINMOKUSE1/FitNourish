import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import {
  ArrowDown,
  ArrowLeft,
  ClipboardList,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  Send,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import {
  Message,
  MessageContent,
  MessageGroup,
} from "../../preview/ui/message";
import { Bubble, BubbleContent } from "../../preview/ui/bubble";
import {
  InputGroup,
  InputGroupTextarea,
  InputGroupAddon,
  InputGroupButton,
} from "../../preview/ui/input-group";
import { ScrollArea } from "../../preview/ui/scroll-area";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import { ErrorNotice } from "../requests";
import { useConversation } from "../messages/useConversation";
import { RecordContext } from "../coach/messages/RecordContext";
import {
  conversationBack,
  messageClock,
  messageDay,
  sourceRecordLink,
  type ChatMessage,
} from "./message-display";
export function StudentConversation() {
  const { conversationId = "" } = useParams();
  return (
    <MobileConversation key={conversationId} conversationId={conversationId} />
  );
}
function MobileConversation({ conversationId }: { conversationId: string }) {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    fieldId = useId();
  const [params] = useSearchParams();
  const [atEnd, setAtEnd] = useState(false);
  const draftKey = ["student-message-draft", me.id, conversationId];
  const draft = useQuery({
    queryKey: draftKey,
    queryFn: async () => "",
    enabled: false,
    initialData: "",
    gcTime: Infinity,
  });
  const thread = useConversation(me, conversationId, atEnd, {
    text: draft.data,
    setText: (text) => cache.setQueryData(draftKey, text),
  });
  const root = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    form = useRef<HTMLFormElement>(null),
    timeline = useRef<HTMLDivElement>(null);
  const following = useRef(true),
    previousLast = useRef(0);
  const viewport = useCallback(
    () =>
      scroll.current?.querySelector<HTMLElement>(
        '[data-slot="scroll-area-viewport"]',
      ),
    [],
  );
  const jump = useCallback(() => {
    const view = viewport();
    if (view) {
      view.scrollTop = view.scrollHeight;
      following.current = true;
      setAtEnd(true);
    }
  }, [viewport]);
  useLayoutEffect(() => {
    if (!thread.lastSeen || previousLast.current === thread.lastSeen) return;
    if (!previousLast.current || following.current) jump();
    previousLast.current = thread.lastSeen;
  }, [thread.lastSeen, thread.messages, me.id, jump]);
  useLayoutEffect(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height =
      Math.min(120, Math.max(44, input.current.scrollHeight)) + "px";
    if (following.current) jump();
  }, [thread.text, jump]);
  useEffect(() => {
    const visual = window.visualViewport;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.current?.style.setProperty(
          "--student-chat-height",
          `${visual?.height ?? window.innerHeight}px`,
        );
        root.current?.style.setProperty(
          "--student-chat-top",
          `${visual?.offsetTop ?? 0}px`,
        );
        if (following.current) jump();
      });
    };
    update();
    visual?.addEventListener("resize", update);
    visual?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      visual?.removeEventListener("resize", update);
      visual?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [jump]);
  const conversation = thread.hidden ? undefined : thread.conversation;
  useEffect(() => {
    if (
      !conversation ||
      !timeline.current ||
      typeof ResizeObserver === "undefined"
    )
      return;
    const observer = new ResizeObserver(() => {
      if (following.current) jump();
    });
    observer.observe(timeline.current);
    return () => observer.disconnect();
  }, [conversation, jump]);
  const { hasNextPage, isFetching, dataUpdatedAt, fetchNextPage } =
    thread.query;
  useEffect(() => {
    if (
      following.current &&
      hasNextPage &&
      !isFetching &&
      !thread.error &&
      document.visibilityState !== "hidden"
    )
      void fetchNextPage();
  }, [
    atEnd,
    hasNextPage,
    isFetching,
    dataUpdatedAt,
    thread.error,
    fetchNextPage,
  ]);
  const groups: { day: string; mine: boolean; items: ChatMessage[] }[] = [];
  for (const message of thread.messages) {
    const last = groups.at(-1),
      mine = message.senderId === me.id;
    if (
      last &&
      last.mine === mine &&
      last.day === messageDay(message.createdAt) &&
      Date.parse(message.createdAt) - Date.parse(last.items.at(-1)!.createdAt) <
        180000
    )
      last.items.push(message);
    else
      groups.push({
        day: messageDay(message.createdAt),
        mine,
        items: [message],
      });
  }
  const back = conversationBack(conversation, params);
  const type =
    conversation?.kind === "feedback"
      ? conversation.workoutLogId
        ? "训练评论"
        : "饮食评论"
      : "私聊";
  return (
    <section className="student-mobile-chat" ref={root} aria-label={type}>
      <header className="student-chat-header">
        <Button variant="ghost" size="icon" asChild>
          <Link
            to={back}
            aria-label={params.get("source") ? "返回原记录" : "返回消息列表"}
          >
            <ArrowLeft size={22} />
          </Link>
        </Button>
        {conversation && (
          <Avatar className="size-10">
            <AvatarFallback className="bg-[#f1e6dd] text-[#99553d]">
              {conversation.coachName.slice(0, 1)}
            </AvatarFallback>
          </Avatar>
        )}
        <div>
          <h1>
            {conversation?.kind === "feedback"
              ? type
              : conversation?.coachName || "聊天"}
          </h1>
          {conversation && (
            <p>
              {conversation.kind === "feedback"
                ? conversation.coachName
                : "教练私聊"}
              {!thread.writable ? " · 只读" : ""}
            </p>
          )}
        </div>
        {conversation?.kind === "private" && (
          <Button asChild variant="ghost" size="icon" className="ml-auto">
            <Link
              to="/student/messages?kind=feedback"
              aria-label="查看记录评论"
            >
              <ClipboardList size={21} />
            </Link>
          </Button>
        )}
      </header>
      {conversation?.kind === "feedback" && (
        <RecordContext
          actor={me.id}
          conversation={conversation}
          destination={sourceRecordLink(conversation)}
          className="student-chat-record"
        />
      )}
      {!conversation ? (
        <div className="student-chat-loading">
          <ErrorNotice error={thread.error ?? thread.readError} />
          {!thread.hidden &&
            (thread.error ? (
              <Button
                variant="outline"
                onClick={() => void thread.query.refetch()}
              >
                重新加载聊天
              </Button>
            ) : (
              <>
                <Skeleton className="h-14 w-4/5 rounded-2xl" />
                <Skeleton className="ml-auto h-20 w-4/5 rounded-2xl" />
              </>
            ))}
        </div>
      ) : (
        <>
          <div className="student-chat-scroll-shell">
            <ScrollArea
              ref={scroll}
              className="student-chat-scroll min-h-0 flex-1"
              onScrollCapture={(event) => {
                const view = event.target as HTMLElement;
                if (view.dataset.slot !== "scroll-area-viewport") return;
                const end =
                  view.scrollHeight - view.clientHeight - view.scrollTop < 36;
                following.current = end;
                setAtEnd(end);
              }}
            >
              <div
                className="student-chat-timeline"
                ref={timeline}
                role="log"
                aria-label="消息记录"
                aria-live="polite"
                aria-relevant="additions text"
              >
                {thread.query.hasPreviousPage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="student-chat-history"
                    disabled={thread.query.isFetchingPreviousPage}
                    onClick={async () => {
                      const view = viewport(),
                        height = view?.scrollHeight ?? 0,
                        top = view?.scrollTop ?? 0;
                      following.current = false;
                      setAtEnd(false);
                      await thread.query.fetchPreviousPage();
                      requestAnimationFrame(() => {
                        if (view)
                          view.scrollTop = top + view.scrollHeight - height;
                      });
                    }}
                  >
                    {thread.query.isFetchingPreviousPage
                      ? "正在加载…"
                      : "查看更早的消息"}
                  </Button>
                )}
                {!thread.messages.length && (
                  <div className="student-chat-empty">
                    <MessageCircle size={32} />
                    <h2>
                      {conversation.kind === "private"
                        ? "和教练聊聊吧"
                        : "说说这次记录"}
                    </h2>
                    <p>
                      {conversation.kind === "private"
                        ? "训练感受、饮食疑问，都可以从这里开始"
                        : "记录的内容和疑问留在一起，之后也方便回看"}
                    </p>
                  </div>
                )}
                <MessageGroup className="gap-4">
                  {groups.map((group, index) => {
                    const first = group.items[0],
                      newDay =
                        index === 0 || groups[index - 1].day !== group.day;
                    const separated =
                      newDay ||
                      Date.parse(first.createdAt) -
                        Date.parse(groups[index - 1].items.at(-1)!.createdAt) >=
                        300000;
                    return (
                      <Fragment key={first.id}>
                        {separated && (
                          <div className="student-chat-time">
                            <time dateTime={first.createdAt}>
                              {newDay
                                ? new Intl.DateTimeFormat("zh-CN", {
                                    timeZone: "Asia/Shanghai",
                                    month: "long",
                                    day: "numeric",
                                    ...(group.day.slice(0, 4) !==
                                    messageDay(new Date().toISOString()).slice(
                                      0,
                                      4,
                                    )
                                      ? { year: "numeric" as const }
                                      : {}),
                                  }).format(new Date(first.createdAt)) + " · "
                                : ""}
                              {messageClock(first.createdAt)}
                            </time>
                          </div>
                        )}
                        <Message align={group.mine ? "end" : "start"}>
                          <MessageContent className="gap-1.5">
                            {group.items.map((message) => (
                              <Bubble
                                key={message.id}
                                align={group.mine ? "end" : "start"}
                                variant={group.mine ? "default" : "outline"}
                                className="max-w-[86%]"
                              >
                                <BubbleContent className="rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed">
                                  <span className="sr-only">
                                    {group.mine ? "我" : conversation.coachName}
                                    ，
                                    {new Date(message.createdAt).toLocaleString(
                                      "zh-CN",
                                      { timeZone: "Asia/Shanghai" },
                                    )}
                                    ：
                                  </span>
                                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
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
                    variant="outline"
                    size="sm"
                    className="student-chat-history"
                    disabled={thread.query.isFetchingNextPage}
                    onClick={() => void thread.query.fetchNextPage()}
                  >
                    {thread.query.isFetchingNextPage
                      ? "加载中…"
                      : "继续加载新消息"}
                  </Button>
                )}
              </div>
            </ScrollArea>
            {!atEnd && thread.messages.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                className="student-chat-latest"
                disabled={thread.query.isFetchingNextPage}
                onClick={() => {
                  if (thread.query.hasNextPage) {
                    following.current = true;
                    void thread.query.fetchNextPage();
                  } else jump();
                }}
              >
                <ArrowDown size={15} />
                {thread.query.hasNextPage ? "加载新消息" : "回到最新"}
              </Button>
            )}
          </div>
          <footer className="student-chat-composer">
            <ErrorNotice error={thread.error ?? thread.readError} />
            {!!thread.error && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void thread.query.refetch()}
              >
                重新加载消息
              </Button>
            )}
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
                  void thread.send().then(() => {
                    requestAnimationFrame(() =>
                      input.current?.focus({ preventScroll: true }),
                    );
                  });
                }}
              >
                <label htmlFor={fieldId} className="sr-only">
                  {conversation.kind === "private"
                    ? "给教练发消息"
                    : "评论这条记录"}
                </label>
                <InputGroup className="items-end rounded-2xl bg-white shadow-none">
                  <InputGroupTextarea
                    ref={input}
                    id={fieldId}
                    className="min-h-11 text-base md:text-base"
                    rows={1}
                    style={{ minHeight: 44, maxHeight: 120 }}
                    placeholder={
                      conversation.kind === "private"
                        ? "给教练发消息…"
                        : "说说这次记录…"
                    }
                    maxLength={4000}
                    value={thread.text}
                    disabled={thread.busy}
                    onChange={(event) => thread.setText(event.target.value)}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        event.nativeEvent.keyCode !== 229 &&
                        window.matchMedia("(pointer: fine)").matches
                      ) {
                        event.preventDefault();
                        form.current?.requestSubmit();
                      }
                    }}
                  />
                  <InputGroupAddon
                    align="inline-end"
                    className="self-end pb-1.5"
                  >
                    <InputGroupButton
                      type="submit"
                      variant="default"
                      size="icon-sm"
                      className="size-10 rounded-xl disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                      aria-label={thread.busy ? "发送中" : "发送消息"}
                      disabled={thread.busy || !thread.text.trim()}
                    >
                      {thread.busy ? (
                        <LoaderCircle size={18} className="animate-spin" />
                      ) : (
                        <Send size={18} />
                      )}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                {thread.text.length > 3600 && (
                  <span className="student-chat-limit">
                    {thread.text.length}/4000
                  </span>
                )}
              </form>
            ) : (
              <div className="student-chat-readonly">
                <LockKeyhole size={16} />
                指导关系已结束，聊天记录可以继续查看
              </div>
            )}
          </footer>
        </>
      )}
    </section>
  );
}
