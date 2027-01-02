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
import { Accordion } from "radix-ui";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Link2,
  MessageCircle,
  ShieldCheck,
  UserRound,
  UserRoundMinus,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import { api } from "../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { useMyProfile } from "../profiles/useMyProfile";
import { openConversation } from "../messages/actions";
import { studentChatLink } from "./message-display";
import { currentCoachQuery, studentRelationshipsQuery } from "./coach-queries";
import { endCoaching } from "./coach-actions";
import { StudentAvatar } from "./StudentAvatar";
import { CoachingScope } from "./CoachingScope";
type Relation = components["schemas"]["RelationshipData"];
export function StudentCoach() {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    navigate = useNavigate(),
    [params] = useSearchParams();
  const query = useQuery(currentCoachQuery(me.id)),
    history = useInfiniteQuery(studentRelationshipsQuery(me.id)),
    profile = useMyProfile(me);
  useRefreshOnFocus(query.refetch);
  useRefreshOnFocus(history.refetch);
  const [ending, setEnding] = useState<Relation>(),
    [endedId, setEndedId] = useState<string>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [notice, setNotice] = useState("");
  const lock = useRef(false),
    denied = isAccessFailure(query.error) || isAccessFailure(error);
  const current = !denied && query.data?.id !== endedId ? query.data : null;
  const past = !isAccessFailure(history.error)
    ? history.data?.pages.flatMap((p) => p.items).filter((r) => !!r.endedAt)
    : undefined;
  const action = async (task: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (reason) {
      setError(reason);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const openPrivate = (relation: Relation) =>
    void action(async () => {
      if (!relation.endedAt) {
        const row = await openConversation({ relationshipId: relation.id });
        navigate(studentChatLink(row));
        return;
      }
      let cursor: string | undefined;
      do {
        const page = checked(
          await api.GET("/api/v1/conversations", {
            params: { query: { kind: "private", cursor } },
          }),
        );
        const row = page.items.find((r) => r.relationshipId === relation.id);
        if (row) {
          navigate(studentChatLink(row));
          return;
        }
        cursor = page.nextCursor ?? undefined;
      } while (cursor);
      setNotice("这段指导没有私聊记录");
    });
  return (
    <div className="student-coach-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student/profile" aria-label="返回个人资料">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>我的教练</h1>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/invite">
            <Link2 size={16} />
            邀请码
          </Link>
        </Button>
      </div>
      {notice && (
        <p className="student-saved-notice" role="status">
          {notice}
        </p>
      )}
      <ErrorNotice error={query.error ?? error} />
      {(query.error || isAccessFailure(error)) && (
        <Button
          variant="outline"
          onClick={() => {
            setError(undefined);
            void query.refetch();
          }}
        >
          重新加载教练
        </Button>
      )}
      {query.isPending && <Skeleton className="h-64 w-full rounded-2xl" />}
      {current && (
        <>
          <section className="student-coach-card">
            <StudentAvatar
              accountId={current.coachId}
              name={current.coachDisplayName}
              size={84}
            />
            <span className="student-status-pill">
              <Check size={11} />
              指导中
            </span>
            <h2>{current.coachDisplayName}</h2>
            <p>
              <CalendarDays size={13} />
              {new Date(current.startedAt).toLocaleDateString("zh-CN", {
                timeZone: "Asia/Shanghai",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
              开始指导
            </p>
            <Button
              className="student-primary w-full"
              disabled={busy}
              onClick={() => openPrivate(current)}
            >
              <MessageCircle size={18} />
              {busy ? "正在打开…" : "联系教练"}
            </Button>
          </section>
          <div className="student-coach-shortcuts">
            <Link to="/student/calendar?view=plans">
              <CalendarDays size={22} />
              <strong>教练计划</strong>
              <span>查看训练与营养安排</span>
              <ChevronRight size={16} />
            </Link>
            <Link to="/student/profile">
              <ClipboardList size={22} />
              <strong>我的资料</strong>
              <span>补充教练需要的信息</span>
              <ChevronRight size={16} />
            </Link>
          </div>
          {!isAccessFailure(profile.error) && profile.data && (
            <div className="student-coach-readiness">
              {(["training", "nutrition"] as const).map((kind) => (
                <div key={kind}>
                  <span>{kind === "training" ? "训练" : "营养"}资料</span>
                  <strong>
                    {profile.data!.readiness[kind].ready
                      ? "已齐全"
                      : `待补 ${profile.data!.readiness[kind].missingFields.length} 项`}
                  </strong>
                </div>
              ))}
            </div>
          )}
          <Accordion.Root
            type="single"
            collapsible
            className="student-coach-disclosure"
          >
            <Accordion.Item value="sharing">
              <Accordion.Header>
                <Accordion.Trigger>
                  <ShieldCheck size={18} />
                  <span>教练能看到哪些内容</span>
                  <ChevronDown size={16} />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Content>
                <CoachingScope />
              </Accordion.Content>
            </Accordion.Item>
          </Accordion.Root>
          <Button
            variant="ghost"
            className="student-end-coaching w-full"
            disabled={busy}
            onClick={() => setEnding(current)}
          >
            <UserRoundMinus size={16} />
            结束这段指导
          </Button>
        </>
      )}
      {query.data === null && !query.error && !current && (
        <div className="student-coach-empty">
          <UserRound size={38} />
          <h2>下一段进步，从认识教练开始</h2>
          <p>已经有教练的邀请码？先看看对方的介绍，再决定是否加入。</p>
          <Button className="student-primary" asChild>
            <Link to="/invite">
              输入邀请码
              <Link2 size={17} />
            </Link>
          </Button>
          <Link to="/student/calendar">
            也可以先按自己的节奏记录
            <ChevronRight size={15} />
          </Link>
        </div>
      )}
      <section id="history" className="student-coaching-history">
        <ErrorNotice error={history.error} />
        <Accordion.Root
          type="single"
          collapsible
          defaultValue={params.get("history") === "1" ? "history" : undefined}
        >
          <Accordion.Item value="history">
            <Accordion.Header>
              <Accordion.Trigger>
                <span>过去的指导</span>
                <ChevronDown size={17} />
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Content>
              {history.isPending && (
                <Skeleton className="my-3 h-20 w-full rounded-xl" />
              )}
              {past?.map((r) => (
                <article key={r.id}>
                  <span className="student-history-avatar">
                    {r.coachDisplayName.slice(0, 1)}
                  </span>
                  <div>
                    <h3>{r.coachDisplayName}</h3>
                    <p>
                      {new Date(r.startedAt).toLocaleDateString("zh-CN", {
                        timeZone: "Asia/Shanghai",
                      })}{" "}
                      —{" "}
                      {new Date(r.endedAt!).toLocaleDateString("zh-CN", {
                        timeZone: "Asia/Shanghai",
                      })}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => openPrivate(r)}
                    >
                      历史私聊
                      <ChevronRight size={13} />
                    </Button>
                  </div>
                </article>
              ))}
              {past?.length === 0 && (
                <p className="student-card-footnote">
                  {history.hasNextPage
                    ? "当前已加载记录中没有已结束的指导"
                    : "还没有过去的指导记录"}
                </p>
              )}
              {history.hasNextPage && (
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={history.isFetchingNextPage}
                  onClick={() => void history.fetchNextPage()}
                >
                  加载更早的指导
                </Button>
              )}
              {history.error && (
                <Button
                  variant="outline"
                  onClick={() => void history.refetch()}
                >
                  重新加载历史
                </Button>
              )}
            </Accordion.Content>
          </Accordion.Item>
        </Accordion.Root>
      </section>
      <Dialog
        open={!!ending}
        onOpenChange={(open) => {
          if (!open && !busy) setEnding(undefined);
        }}
      >
        <DialogContent className="student-dialog max-w-[calc(100%_-_32px)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>结束与{ending?.coachDisplayName}的指导？</DialogTitle>
            <DialogDescription>
              已有个人记录会保留，你仍可以自主记录。
            </DialogDescription>
          </DialogHeader>
          <CoachingScope ending />
          <ErrorNotice error={error} />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setEnding(undefined)}
            >
              继续指导
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  if (!ending) return;
                  await endCoaching(ending.id);
                  setEndedId(ending.id);
                  setEnding(undefined);
                  cache.removeQueries({
                    predicate: (q) => q.queryKey[0] !== "identity",
                  });
                  setNotice("指导已结束，个人记录仍然保留");
                  await Promise.all([query.refetch(), history.refetch()]);
                })
              }
            >
              {busy ? "正在处理…" : "确认结束指导"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
