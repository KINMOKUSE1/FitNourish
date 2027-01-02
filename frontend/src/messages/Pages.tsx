import {CoachMessages} from "../coach/Messages";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams } from "react-router";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { inboxQuery, pollWhenVisible } from "./queries";
import { Thread } from "./Thread";
import { conversationDestination } from "./links";
export function InboxPage() {
 const actor=useLoaderData<Identity>();
 return actor.role==="coach"?<CoachMessages/>:<LegacyInbox/>;
}
function LegacyInbox(){
  const me = useLoaderData<Identity>();
  const query = useInfiniteQuery({
    ...inboxQuery(me.id),
    refetchOnMount: false,
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <section className="card home">
      <h1>消息与记录反馈</h1>
      <p>
        <Link to={`/${me.role}`}>返回首页</Link> ·{" "}
        <Link
          to={
            me.role === "coach" ? "/coach/students" : "/student/relationships"
          }
        >
          {me.role === "coach" ? "从学员档案打开私聊" : "从我的教练打开私聊"}
        </Link>
      </p>
      <ErrorNotice error={query.error} />
      <Button onClick={() => void query.refetch()}>刷新收件箱</Button>
      <div className="split message-list">
        {!isAccessFailure(query.error) &&
          query.data &&
          (["private", "feedback"] as const).map((kind) => (
            <section
              className="panel"
              key={kind}
              aria-label={kind === "private" ? "私聊消息" : "反馈通知"}
            >
              <h2>{kind === "private" ? "私聊" : "记录反馈"}</h2>
              {rows.filter((row) => row.kind === kind).length === 0 && (
                <p>
                  {query.hasNextPage ? "已加载的会话中暂无" : "暂无"}
                  {kind === "private" ? "私聊" : "记录反馈"}。
                </p>
              )}
              {rows
                .filter((row) => row.kind === kind)
                .map((row) => (
                  <article key={row.id} className="message-row">
                    <h3>
                      <Link to={conversationDestination(me.role, row)}>
                        {kind === "feedback"
                          ? row.workoutLogId
                            ? "训练反馈"
                            : "饮食反馈"
                          : "私聊"}
                        ：
                        {kind === "feedback"
                          ? row.recordLabel
                          : me.role === "coach"
                            ? row.studentName
                            : row.coachName}
                      </Link>
                    </h3>
                    <p>
                      {me.role === "coach" ? row.studentName : row.coachName} ·{" "}
                      {row.recordDay ?? "关系内私聊"}
                    </p>
                    <p>
                      未读 {row.unreadCount} ·{" "}
                      {row.writable ? "指导中" : "只读"}
                    </p>
                    {row.lastMessage ? (
                      <>
                        <p className="break-words">{row.lastMessage.body}</p>
                        <p>
                          {new Date(row.lastMessage.createdAt).toLocaleString(
                            "zh-CN",
                            { timeZone: "Asia/Shanghai" },
                          )}
                        </p>
                      </>
                    ) : (
                      <p>暂无消息。</p>
                    )}
                  </article>
                ))}
            </section>
          ))}
      </div>
      {query.hasNextPage && (
        <Button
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
  const me=useLoaderData<Identity>();
  if(me.role==="coach")return <CoachMessages conversationId={conversationId}/>;
  return (
    <section className="card home">
      <h1>会话</h1>
      <Thread key={conversationId} conversationId={conversationId} />
    </section>
  );
}
