import { useRef, useState } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import { Tabs } from "radix-ui";
import {
  ChevronRight,
  Dumbbell,
  LockKeyhole,
  MessageCircle,
  MessageSquareText,
  Search,
  Send,
  Utensils,
  X,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from "../../preview/ui/input-group";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { Skeleton } from "../../preview/ui/skeleton";
import { api, type Identity } from "../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { inboxQuery, pollWhenVisible } from "../messages/queries";
import { openConversation } from "../messages/actions";
import {
  messageListTime,
  studentChatLink,
  type Conversation,
} from "./message-display";
export function StudentMessages() {
  const me = useLoaderData<Identity>();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") === "feedback" ? "feedback" : "private";
  const [search, setSearch] = useState("");
  const [contact, setContact] = useState(false);
  const query = useInfiniteQuery({
    ...inboxQuery(me.id, kind),
    refetchOnMount: false,
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const rows = !isAccessFailure(query.error)
    ? query.data?.pages.flatMap((p) => p.items)
    : undefined;
  const needle = search.trim().toLocaleLowerCase();
  const shown = rows?.filter((row) =>
    [row.coachName, row.recordLabel, row.recordDay, row.lastMessage?.body]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .includes(needle),
  );
  return (
    <div className="student-inbox">
      <div className="student-section-line student-mobile-title">
        <h1>消息</h1>
        <Button size="sm" variant="ghost" onClick={() => setContact(true)}>
          <MessageSquareText size={18} />
          联系教练
        </Button>
      </div>
      <Tabs.Root
        value={kind}
        onValueChange={(value) => {
          setSearch("");
          setParams({ kind: value });
        }}
      >
        <Tabs.List className="student-segmented" aria-label="消息分类">
          <Tabs.Trigger value="private">
            <MessageCircle size={17} />
            私聊
          </Tabs.Trigger>
          <Tabs.Trigger value="feedback">
            <MessageSquareText size={17} />
            记录评论
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value={kind}>
          <InputGroup className="student-inbox-search h-11 bg-white">
            <InputGroupAddon>
              <Search size={18} />
            </InputGroupAddon>
            <InputGroupInput
              className="text-base md:text-base"
              placeholder="搜索当前列表…"
              aria-label="搜索当前已加载会话"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-sm"
                  aria-label="清除搜索"
                  onClick={() => setSearch("")}
                >
                  <X size={17} />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          <ErrorNotice error={query.error} />
          {query.error && (
            <Button variant="outline" onClick={() => void query.refetch()}>
              重新加载消息
            </Button>
          )}
          {query.isPending && (
            <div className="student-inbox-loading">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
          )}
          <div
            className="student-conversation-list"
            aria-label={kind === "private" ? "私聊会话" : "记录评论会话"}
          >
            {shown?.map((row) => (
              <InboxRow key={row.id} row={row} />
            ))}
          </div>
          {shown && !shown.length && (
            <div className="student-inbox-empty">
              <span>
                <MessageCircle size={30} />
              </span>
              <h2>
                {needle
                  ? "没有匹配的会话"
                  : kind === "private"
                    ? "和教练说说最近的情况"
                    : "训练与饮食的讨论会在这里"}
              </h2>
              <p>
                {needle
                  ? query.hasNextPage
                    ? "可以继续加载更早的会话，或换个关键词"
                    : "试试教练姓名、记录名称或消息内容"
                  : kind === "private"
                    ? "时间安排、训练感受，都可以直接聊"
                    : "也可以从已记录的训练或餐次打开评论"}
              </p>
              {!needle && kind === "private" && (
                <Button onClick={() => setContact(true)}>
                  联系教练
                  <Send size={16} />
                </Button>
              )}
              {!needle && kind === "feedback" && (
                <Button variant="outline" asChild>
                  <Link to="/student/calendar">
                    看看我的记录
                    <ChevronRight size={16} />
                  </Link>
                </Button>
              )}
            </div>
          )}
          {query.hasNextPage && (
            <Button
              variant="ghost"
              className="student-message-more w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? "加载中…" : "加载更早的会话"}
            </Button>
          )}
          {!!needle && query.hasNextPage && (
            <p className="student-list-footnote">当前搜索范围为已加载的会话</p>
          )}
        </Tabs.Content>
      </Tabs.Root>
      <CoachContact open={contact} close={() => setContact(false)} />
    </div>
  );
}
function InboxRow({ row }: { row: Conversation }) {
  const feedback = row.kind === "feedback",
    Icon = row.workoutLogId ? Dumbbell : Utensils;
  return (
    <Link className="student-conversation-row" to={studentChatLink(row)}>
      <div className="student-message-avatar">
        <Avatar className="size-12">
          <AvatarFallback
            className={
              feedback
                ? "bg-[#eeece5] text-[#9a8665]"
                : "bg-[#f2e6de] text-[#99553d]"
            }
          >
            {feedback ? <Icon size={22} /> : row.coachName.slice(0, 1)}
          </AvatarFallback>
        </Avatar>
      </div>
      <div className="student-conversation-copy">
        <div className="student-conversation-line">
          <h2>
            {feedback
              ? row.recordLabel || (row.workoutLogId ? "训练评论" : "饮食评论")
              : row.coachName}
          </h2>
          {row.lastMessage && (
            <time dateTime={row.lastMessage.createdAt}>
              {messageListTime(row.lastMessage.createdAt)}
            </time>
          )}
        </div>
        {feedback && (
          <p className="student-conversation-source">
            {row.recordDay} · {row.coachName}
            {row.recordRemoved ? " · 记录已移除" : ""}
          </p>
        )}
        <div className="student-conversation-line">
          <p className="student-conversation-preview">
            {row.lastMessage
              ? `${row.lastMessage.authorRole === "student" ? "我：" : ""}${row.lastMessage.body}`
              : feedback
                ? "还没有评论，聊聊这次记录吧"
                : "还没有消息，和教练打个招呼吧"}
          </p>
          {row.unreadCount > 0 && (
            <span
              className="student-unread"
              aria-label={`${row.unreadCount}条未读`}
            >
              {row.unreadCount > 99 ? "99+" : row.unreadCount}
            </span>
          )}
        </div>
        {!row.writable && (
          <span className="student-message-history">
            <LockKeyhole size={10} />
            历史会话 · 只读
          </span>
        )}
      </div>
    </Link>
  );
}
function CoachContact({ open, close }: { open: boolean; close: () => void }) {
  const me = useLoaderData<Identity>(),
    navigate = useNavigate(),
    cache = useQueryClient();
  const query = useQuery({
    queryKey: ["student-current-coach", me.id],
    enabled: open,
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
  useRefreshOnFocus(query.refetch, open);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>();
  const lock = useRef(false);
  const relation = !isAccessFailure(query.error) ? query.data : undefined;
  const start = async () => {
    if (!relation || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const row = await openConversation({ relationshipId: relation.id });
      void cache.invalidateQueries({ queryKey: ["inbox", me.id] });
      close();
      navigate(studentChatLink(row));
    } catch (reason) {
      setError(reason);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) close();
      }}
    >
      <SheetContent side="bottom" className="student-sheet gap-0 rounded-t-3xl">
        <SheetHeader>
          <SheetTitle>联系教练</SheetTitle>
          <SheetDescription>
            和当前教练聊聊训练、饮食或时间安排
          </SheetDescription>
        </SheetHeader>
        <div className="student-contact-body">
          <ErrorNotice error={query.error ?? error} />
          {query.error && (
            <Button variant="outline" onClick={() => void query.refetch()}>
              重新加载教练
            </Button>
          )}
          {query.isPending && <Skeleton className="h-20 w-full rounded-xl" />}
          {relation && (
            <>
              <div className="student-contact-person">
                <Avatar className="size-14">
                  <AvatarFallback>
                    {relation.coachDisplayName.slice(0, 1) || "教"}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h2>{relation.coachDisplayName || "我的教练"}</h2>
                  <p>当前指导教练</p>
                </div>
              </div>
              <Button
                className="student-primary w-full"
                disabled={busy}
                onClick={() => void start()}
              >
                {busy ? "正在打开…" : "发消息"}
                <Send size={17} />
              </Button>
            </>
          )}
          {relation === null && (
            <div className="student-calendar-empty">
              <MessageCircle size={30} />
              <h2>暂时没有指导教练</h2>
              <p>加入教练指导后就可以直接联系</p>
              <Button variant="outline" asChild>
                <Link to="/student/relationships" onClick={close}>
                  查看我的教练
                </Link>
              </Button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
