import { useEffect, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import {
  MessageSquareText,
  Plus,
  Search,
  LockKeyhole,
  Dumbbell,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Badge } from "../../preview/ui/badge";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandItem,
} from "../../preview/ui/command";
import { api, type Identity } from "../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import {
  inboxQuery,
  messagesQuery,
  pollWhenVisible,
  type ConversationKind,
} from "../messages/queries";
import { conversationDestination } from "../messages/links";
import { CoachConversation } from "./messages/CoachConversation";
import { useRoster } from "./Students";
import { businessToday } from "../business-time";

function shortTime(date: string) {
  const value = new Date(date);
  return value.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }) ===
    businessToday()
    ? value.toLocaleTimeString("zh-CN", {
        timeZone: "Asia/Shanghai",
        hour: "2-digit",
        minute: "2-digit",
      })
    : value.toLocaleDateString("zh-CN", {
        timeZone: "Asia/Shanghai",
        month: "numeric",
        day: "numeric",
      });
}
export function CoachMessages({ conversationId }: { conversationId?: string }) {
  const me = useLoaderData<Identity>(),
    navigate = useNavigate(),
    cache = useQueryClient();
  const [params] = useSearchParams();
  const loadedConversation = cache.getQueryData(
    messagesQuery(me.id, conversationId ?? "").queryKey,
  )?.pages[0]?.conversation;
  const filter: ConversationKind =
    params.get("kind") === "feedback"
      ? "feedback"
      : params.get("kind") === "private"
        ? "private"
        : (loadedConversation?.kind ?? "private");
  const query = useInfiniteQuery({
    ...inboxQuery(me.id, filter),
    refetchOnMount: false,
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const [search, setSearch] = useState(""),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const roster = useRoster(open);
  const all = isAccessFailure(query.error)
    ? []
    : query.data?.pages.flatMap((page) => page.items) || [];
  const rows = all.filter((row) =>
    [row.studentName, row.recordLabel, row.lastMessage?.body].some((value) =>
      value?.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
    ),
  );
  const defaultConversation =
    all.find((row) => row.lastMessage)?.id || all[0]?.id;
  const selected = conversationId || defaultConversation;
  useEffect(() => {
    if (!conversationId && defaultConversation)
      navigate(
        "/coach/conversations/" + defaultConversation + "?kind=" + filter,
        {
          replace: true,
        },
      );
  }, [conversationId, defaultConversation, filter, navigate]);
  const start = async (relationshipId: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const result = checked(
        await api.POST("/api/v1/conversations", {
          params: { header: { "X-FitNourish-Request": "web" } },
          body: { relationshipId },
        }),
      );
      setOpen(false);
      await cache.invalidateQueries({ queryKey: ["inbox", me.id] });
      navigate(conversationDestination("coach", result));
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="coach-messages message-center" aria-label="消息中心">
      {query.error && (
        <div className="message-center-status">
          <ErrorNotice error={query.error} />
        </div>
      )}
      <div className="coach-message-grid">
        <aside className="message-center-list" aria-label="会话列表">
          <div className="message-center-tools">
            <div className="message-center-title">
              <h1>消息中心</h1>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="新建会话"
                title="联系学员，发起私聊"
                onClick={() => setOpen(true)}
              >
                <Plus aria-hidden="true" />
              </Button>
            </div>
            <div className="relative">
              <Search
                aria-hidden="true"
                size={15}
                className="absolute left-3 top-2 text-muted-foreground"
              />
              <Input
                className="h-8 pl-9 text-sm"
                aria-label="搜索会话"
                placeholder="筛选当前列表…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="message-center-filters">
              {[
                ["private", "私聊"],
                ["feedback", "记录评论"],
              ].map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant="ghost"
                  className="h-8 text-xs"
                  aria-pressed={filter === value}
                  onClick={() => {
                    setSearch("");
                    navigate("/coach/messages?kind=" + value);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <ScrollArea className="message-list-scroll">
            {query.isPending && (
              <p role="status" className="p-5 text-xs text-muted-foreground">
                正在载入会话…
              </p>
            )}
            {!query.isPending && !rows.length && (
              <div className="conversation-empty">
                <MessageSquareText aria-hidden="true" size={24} />
                <p>
                  {search
                    ? "没有匹配的会话"
                    : filter === "private"
                      ? "暂无私聊"
                      : "暂无记录评论"}
                </p>
                {!search && filter === "private" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOpen(true)}
                  >
                    联系学员
                  </Button>
                )}
              </div>
            )}
            {rows.map((row) => (
              <Link
                key={row.id}
                aria-current={selected === row.id ? "page" : undefined}
                to={conversationDestination("coach", row)}
                className="message-center-row"
                title={
                  row.kind === "feedback"
                    ? row.studentName + " · " + row.recordLabel
                    : row.studentName
                }
              >
                <Avatar
                  key={row.studentId + ":" + row.studentName}
                  className="size-8"
                  aria-hidden="true"
                >
                  <AvatarFallback className="bg-[#eeede9] text-xs text-[#756e62]">
                    {(row.studentName || "学员").slice(0, 1)}
                  </AvatarFallback>
                </Avatar>
                <span className="message-row-body">
                  <span className="message-row-title">
                    <strong>{row.studentName || "学员"}</strong>
                    <time
                      dateTime={row.lastMessage?.createdAt}
                      title={
                        row.lastMessage
                          ? new Date(row.lastMessage.createdAt).toLocaleString(
                              "zh-CN",
                              { timeZone: "Asia/Shanghai" },
                            )
                          : undefined
                      }
                    >
                      {row.lastMessage
                        ? shortTime(row.lastMessage.createdAt)
                        : ""}
                    </time>
                  </span>
                  <span className="message-row-preview">
                    <span>
                      {row.kind === "feedback" ? (
                        row.workoutLogId ? (
                          <Dumbbell size={12} aria-label="训练评论" />
                        ) : (
                          <Utensils size={12} aria-label="饮食评论" />
                        )
                      ) : null}
                      <span className="message-preview-text">
                        {row.kind === "feedback"
                          ? [
                              row.recordDay?.slice(5).replace("-", "/"),
                              row.recordLabel || "记录",
                            ]
                              .filter(Boolean)
                              .join(" ") + " · "
                          : ""}
                        {row.lastMessage?.body || "尚无消息"}
                      </span>
                      {!row.writable && (
                        <LockKeyhole size={12} aria-label="只读" />
                      )}
                    </span>
                    {row.unreadCount > 0 && (
                      <Badge
                        aria-label={row.unreadCount + "条未读消息"}
                        className="bg-[#706556] text-white"
                      >
                        {row.unreadCount > 99 ? "99+" : row.unreadCount}
                      </Badge>
                    )}
                  </span>
                </span>
              </Link>
            ))}
            {query.hasNextPage && (
              <Button
                className="m-3"
                variant="ghost"
                size="sm"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                更多会话
              </Button>
            )}
          </ScrollArea>
        </aside>
        <div className="message-center-current">
          {selected ? (
            <CoachConversation key={selected} conversationId={selected} />
          ) : (
            <div className="message-center-welcome">
              <MessageSquareText size={32} aria-hidden="true" />
              <span>选择学员开始交流</span>
              <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                <Plus aria-hidden="true" />
                联系学员
              </Button>
            </div>
          )}
        </div>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="desk sm:max-w-md">
          <DialogHeader>
            <DialogTitle>联系学员</DialogTitle>
            <DialogDescription className="sr-only">
              选择一位正在指导的学员
            </DialogDescription>
          </DialogHeader>
          <ErrorNotice error={error || roster.error} />
          <Command>
            <CommandInput placeholder="搜索学员姓名…" />
            <CommandList>
              {roster.isFetching ? (
                <p role="status" className="p-4 text-sm">
                  正在载入学员…
                </p>
              ) : (
                <>
                  <CommandEmpty>没有匹配的学员</CommandEmpty>
                  {roster.data?.students.map((student) => (
                    <CommandItem
                      disabled={busy}
                      key={student.id}
                      value={student.id}
                      keywords={[student.name]}
                      onSelect={() => void start(student.id)}
                    >
                      <Avatar className="size-7">
                        <AvatarFallback>
                          {student.name.slice(0, 1)}
                        </AvatarFallback>
                      </Avatar>
                      <span>{student.name}</span>
                    </CommandItem>
                  ))}
                </>
              )}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </section>
  );
}
