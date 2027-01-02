import { useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useNavigate } from "react-router";
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  ClipboardList,
  Link2,
  UserRoundMinus,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import {
  studentNotificationsQuery,
  readStudentNotification,
} from "./notification-queries";
import { studentRelationshipsQuery } from "./coach-queries";
import { messageListTime } from "./message-display";
type Notice = components["schemas"]["NotificationData"];
const types = {
  relationship_started: {
    Icon: Link2,
    title: "新的指导开始了",
    body: "查看你的指导教练与联系入口",
  },
  relationship_ended: {
    Icon: UserRoundMinus,
    title: "这段指导已结束",
    body: "已有个人记录保留，仍可以自主训练",
  },
  profile_suggestion: {
    Icon: ClipboardList,
    title: "教练发来了资料建议",
    body: "看看哪些信息可以补充",
  },
};
export function StudentNotifications() {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    navigate = useNavigate(),
    options = studentNotificationsQuery(me.id);
  const query = useInfiniteQuery(options),
    relations = useInfiniteQuery(studentRelationshipsQuery(me.id));
  useRefreshOnFocus(query.refetch);
  useRefreshOnFocus(relations.refetch);
  const [busy, setBusy] = useState<string>(),
    [error, setError] = useState<unknown>(),
    lock = useRef(false);
  const items = !isAccessFailure(query.error)
    ? (query.data?.pages.flatMap((p) => p.items) ?? [])
    : [];
  const relationships = !isAccessFailure(relations.error)
    ? (relations.data?.pages.flatMap((p) => p.items) ?? [])
    : [];
  const open = async (item: Notice, onlyRead = false) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(item.id);
    setError(undefined);
    try {
      if (!item.readAt) {
        await readStudentNotification(item.id);
        cache.setQueryData(options.queryKey, (old) =>
          old
            ? {
                ...old,
                pages: old.pages.map((page) => ({
                  ...page,
                  items: page.items.map((n) =>
                    n.id === item.id
                      ? { ...n, readAt: new Date().toISOString() }
                      : n,
                  ),
                })),
              }
            : old,
        );
        void cache.invalidateQueries({ queryKey: options.queryKey });
      }
      if (!onlyRead) {
        const past =
          item.kind === "relationship_ended" ||
          relationships.some((r) => r.id === item.relationshipId && r.endedAt);
        navigate(
          item.kind === "profile_suggestion"
            ? "/student/profile?advice=1"
            : past
              ? "/student/relationships?history=1#history"
              : "/student/relationships",
        );
      }
    } catch (reason) {
      setError(reason);
    } finally {
      lock.current = false;
      setBusy(undefined);
    }
  };
  return (
    <div className="student-notifications-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student" aria-label="返回今日">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>通知</h1>
      </div>
      <ErrorNotice error={query.error ?? error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载通知
        </Button>
      )}
      {query.isPending && (
        <div className="student-catalog-skeleton">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      )}
      <div className="student-notification-list">
        {items.map((item) => {
          const type = types[item.kind],
            relation = relationships.find((r) => r.id === item.relationshipId);
          return (
            <article key={item.id} className={item.readAt ? "read" : "unread"}>
              <span className="student-notification-icon">
                <type.Icon size={20} />
              </span>
              <div>
                <header>
                  <h2>{type.title}</h2>
                  {!item.readAt && (
                    <span className="student-unread-dot" aria-label="未读" />
                  )}
                </header>
                <p>
                  {relation?.coachDisplayName
                    ? `${relation.coachDisplayName} · `
                    : ""}
                  {type.body}
                </p>
                <time
                  dateTime={item.createdAt}
                  title={new Date(item.createdAt).toLocaleString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                  })}
                >
                  {messageListTime(item.createdAt)}
                </time>
                <footer>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!!busy}
                    onClick={() => void open(item)}
                  >
                    {busy === item.id
                      ? "处理中…"
                      : item.kind === "profile_suggestion"
                        ? "查看建议"
                        : "查看指导"}
                    <ChevronRight size={15} />
                  </Button>
                  {item.readAt ? (
                    <span>
                      <Check size={12} />
                      已读
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!!busy}
                      onClick={() => void open(item, true)}
                    >
                      标为已读
                    </Button>
                  )}
                </footer>
              </div>
            </article>
          );
        })}
      </div>
      {!query.isPending && !query.error && !items.length && (
        <section className="student-catalog-empty">
          <Bell size={37} />
          <h2>暂时没有新通知</h2>
          <p>指导变化和教练资料建议会出现在这里。</p>
          <Button variant="outline" asChild>
            <Link to="/student/messages">
              联系教练
              <ChevronRight size={16} />
            </Link>
          </Button>
        </section>
      )}
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="student-catalog-more w-full"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "加载中…" : "加载更早的通知"}
        </Button>
      )}
    </div>
  );
}
