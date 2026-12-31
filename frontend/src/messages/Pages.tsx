import { useSearchParams } from "react-router";
import { Dumbbell, MessageCircle, Salad } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams } from "react-router";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { inboxQuery, pollWhenVisible } from "./queries";
import { Thread } from "./Thread";
import { conversationDestination } from "./links";
export function InboxPage() {
  const me = useLoaderData<Identity>();
  const query = useInfiniteQuery({
    ...inboxQuery(me.id),
    refetchOnMount: false,
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const [params, update] = useSearchParams();
  const unread = params.get("show") === "unread";
  const all = query.data?.pages.flatMap((page) => page.items) ?? [];
  const pending = all.filter((r) => r.unreadCount > 0);
  const rows = unread ? pending : all;
  return (
    <section className="card home inbox">
      <h1>消息与记录反馈</h1>
      <p>
        <Link to={`/${me.role}`}>返回首页</Link> ·{" "}
        <Link to={`/${me.role}/relationships`}>
          {me.role === "coach" ? "从学员档案打开私聊" : "从我的教练打开私聊"}
        </Link>
      </p>
      <ErrorNotice error={query.error} />
      <div className="list-switch">
        <Button
          className="quiet"
          aria-pressed={!unread}
          onClick={() => update({}, { replace: true })}
        >
          全部会话
        </Button>
        <Button
          className="quiet"
          aria-pressed={unread}
          onClick={() => update({ show: "unread" }, { replace: true })}
        >
          只看未读
          {!query.hasNextPage &&
            !isAccessFailure(query.error) &&
            query.data &&
            " · " + pending.length}
        </Button>
        <Button className="quiet" onClick={() => void query.refetch()}>
          刷新收件箱
        </Button>
      </div>
      {unread && query.hasNextPage && (
        <p>仅筛选已载入的会话，继续载入可查找更早的未读消息。</p>
      )}
      <div className="mailboxes">
        {!isAccessFailure(query.error) &&
          query.data &&
          (["private", "feedback"] as const).map((kind) => (
            <section
              key={kind}
              aria-label={kind === "private" ? "私聊消息" : "反馈通知"}
            >
              <h2>{kind === "private" ? "私聊" : "记录反馈"}</h2>
              {rows.filter((row) => row.kind === kind).length === 0 && (
                <p>
                  暂无{unread && "未读"}
                  {kind === "private" ? "私聊" : "记录反馈"}。
                </p>
              )}
              {rows
                .filter((row) => row.kind === kind)
                .map((row) => (
                  <article
                    key={row.id}
                    className="list-item"
                    data-unread={row.unreadCount > 0}
                  >
                    <div className="line">
                      <h3>
                        {kind === "private" ? (
                          <MessageCircle />
                        ) : row.workoutLogId ? (
                          <Dumbbell />
                        ) : (
                          <Salad className="food" />
                        )}
                        <Link to={conversationDestination(me.role, row)}>
                          {kind === "feedback"
                            ? (row.workoutLogId ? "训练反馈" : "饮食反馈") +
                              "：" +
                              (row.recordLabel ?? "查看记录")
                            : "私聊：" +
                              (me.role === "coach"
                                ? row.studentName
                                : row.coachName)}
                        </Link>
                      </h3>
                      {row.unreadCount > 0 && (
                        <span className="new-count">
                          未读 {row.unreadCount}
                        </span>
                      )}
                    </div>
                    <p>
                      {kind === "feedback" && (
                        <>
                          <b>
                            {me.role === "coach"
                              ? row.studentName
                              : row.coachName}
                          </b>{" "}
                          · {row.recordDay} ·{" "}
                        </>
                      )}
                      {row.writable ? "指导中" : "只读"}
                      {row.lastMessage && (
                        <time dateTime={row.lastMessage.createdAt}>
                          {new Date(row.lastMessage.createdAt).toLocaleString(
                            "zh-CN",
                            {
                              timeZone: "Asia/Shanghai",
                              year: "numeric",
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </time>
                      )}
                    </p>
                    <p className="break-words">
                      {row.lastMessage?.body ?? "暂无消息。"}
                    </p>
                  </article>
                ))}
            </section>
          ))}
      </div>
      {query.hasNextPage && (
        <Button
          className="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          载入更多会话
        </Button>
      )}
    </section>
  );
}
export function ConversationPage() {
  const { conversationId = "" } = useParams();
  return (
    <section className="card home">
      <h1>会话</h1>
      <Thread key={conversationId} conversationId={conversationId} />
    </section>
  );
}
