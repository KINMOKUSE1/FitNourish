import { useState } from "react";
import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import {
  ArrowRight,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  MessageSquareText,
  Plus,
  UsersRound,
  Utensils,
  Check,
  CircleDashed,
  type LucideIcon,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Badge } from "../../preview/ui/badge";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import { DataTable } from "../../preview/components/data-table";
import { makeColumns, toolbar } from "../../preview/student-table";
import { useRoster, RecentExecution, ExecutionMenu } from "./Students";
import { type Student } from "../../preview/roster";
import { api, type Identity } from "../api";
import { checked, ErrorNotice } from "../requests";
import { inboxQuery, pollWhenVisible } from "../messages/queries";
import { conversationDestination } from "../messages/links";
import { OpenConversation } from "../messages/Entry";
import { profileQuery } from "../private-queries";
import { progressQuery } from "../progress/queries";
import { completenessLabels } from "../progress/labels";
import { businessToday, type Version } from "../plans/types";
import { formatted } from "../plans/nutrition-types";
import { PreparationStatus } from "../profiles/Readiness";
import { statuses } from "../workouts/status";
const columns = makeColumns(true, (s) => <ExecutionMenu student={s} />);
function StudentFace({ name }: { name: string }) {
  return (
    <Avatar className="size-8">
      <AvatarFallback className="text-xs font-medium">
        {name.slice(0, 1)}
      </AvatarFallback>
    </Avatar>
  );
}
export function Students() {
  const list = useRoster();
  return (
    <section className="space-y-6">
      <div>
        <h1>学员名单</h1>
        <p className="mt-1.5 text-muted-foreground">
          {list.data && !list.error
            ? "正在指导 " +
              list.data.students.length +
              " 名学员，可按训练和营养资料筛选。"
            : "查看当前指导中的学员"}
        </p>
      </div>
      <ErrorNotice error={list.error} />
      {list.isPending ? (
        <p role="status">正在核对指导关系和档案…</p>
      ) : list.isError ? (
        <Button variant="outline" onClick={() => list.refetch()}>
          重新加载
        </Button>
      ) : (
        <div className="roster">
          <DataTable
            columns={columns}
            data={list.data.students}
            rowId={(s) => s.id}
            toolbar={toolbar}
          />
        </div>
      )}
    </section>
  );
}
function Stat({
  icon: Icon,
  title,
  n,
  total,
  hint,
  to,
}: {
  icon: LucideIcon;
  title: string;
  n?: number;
  total?: number;
  hint: string;
  to: string;
}) {
  return (
    <Link to={to} className="panel block transition-colors hover:bg-surface">
      <div className="flex items-center justify-between font-medium">
        {title}
        <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
      </div>
      <div className="my-2 flex items-center justify-between">
        <span className="text-[30px] leading-10 font-semibold tracking-tight tabular-nums">
          {n ?? "—"}
          {total != null && (
            <span className="ml-2 text-base font-normal text-muted-foreground">
              / {total}
            </span>
          )}
        </span>
        {total != null && total > 0 && n != null && (
          <span aria-hidden className="flex h-7 w-2/5 gap-[3px]">
            {Array.from({ length: Math.min(total, 28) }, (_, i) => (
              <span
                key={i}
                className={
                  "flex-1 rounded-xs " +
                  (i < Math.round((n / total) * Math.min(total, 28))
                    ? "bg-primary"
                    : "bg-muted")
                }
              />
            ))}
          </span>
        )}
      </div>
      <div className="text-xs text-muted-foreground">{hint}</div>
    </Link>
  );
}
function Recent() {
  const me = useLoaderData<Identity>();
  const inbox = useInfiniteQuery({
    ...inboxQuery(me.id),
    refetchInterval: pollWhenVisible,
  });
  const rows = inbox.data?.pages[0].items.slice(0, 5);
  return (
    <section className="panel">
      <div className="flex items-center justify-between">
        <h2>最近会话</h2>
        <Button asChild variant="ghost" size="icon-sm">
          <Link to="/coach/messages" aria-label="查看所有会话">
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <ErrorNotice error={inbox.error} />
      {inbox.isPending && (
        <p className="my-6 text-muted-foreground">正在读取会话…</p>
      )}
      {!inbox.error && rows?.length === 0 && (
        <div className="grid justify-items-center gap-2 py-7 text-muted-foreground">
          <MessageSquareText aria-hidden="true" size={22} strokeWidth={1.5} />
          <span>暂无会话</span>
          <Link
            className="text-xs underline underline-offset-4"
            to="/coach/students"
          >
            从学员概览发起私聊
          </Link>
        </div>
      )}
      {!inbox.error &&
        rows?.map((r) => (
          <Link
            className="mt-5 flex items-center gap-3 hover:underline"
            to={conversationDestination("coach", r)}
            key={r.id}
          >
            <StudentFace name={r.studentName || "学员"} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">
                {r.studentName} ·{" "}
                {r.kind === "private" ? "私聊" : r.recordLabel}
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {r.lastMessage?.body || "暂无消息"}
              </p>
            </div>
            {r.unreadCount > 0 && <Badge>{r.unreadCount}</Badge>}
          </Link>
        ))}
    </section>
  );
}
function Missing({ item }: { item: Student["training"] }) {
  return item.ready ? (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <Check aria-hidden="true" size={14} />
      已齐全
    </span>
  ) : (
    <span
      title={item.missingFields.map((f) => f.label).join("、")}
      className="flex items-center gap-1.5 font-medium"
    >
      <CircleDashed aria-hidden="true" size={14} />缺{" "}
      {item.missingFields.length} 项
    </span>
  );
}
export function Dashboard() {
  const list = useRoster();
  const [filter, setFilter] = useState<"all" | "training" | "nutrition">("all");
  const rows = list.isError ? undefined : list.data?.students;
  const missing = rows?.filter((s) =>
    filter === "all"
      ? !s.training.ready || !s.nutrition.ready
      : !s[filter].ready,
  );
  const [page, setPage] = useState(0);
  const [reviewPage, setReviewPage] = useState(0);
  const review = Math.min(
    reviewPage,
    Math.max(0, Math.ceil((rows?.length ?? 0) / 4) - 1),
  );
  const index = Math.min(
    page,
    Math.max(0, Math.ceil((missing?.length ?? 0) / 7) - 1),
  );
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 aria-label="教练首页">工作台</h1>
        <Button asChild>
          <Link to="/coach/invitations">
            <Plus aria-hidden="true" />
            邀请学员
          </Link>
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Stat
          title="指导中学员"
          icon={UsersRound}
          n={rows?.length}
          hint={
            rows
              ? "两类资料均齐全 " +
                rows.filter((s) => s.training.ready && s.nutrition.ready)
                  .length +
                " 人"
              : "当前有效指导关系"
          }
          to="/coach/students"
        />
        {(["training", "nutrition"] as const).map((k) => (
          <Stat
            key={k}
            title={k === "training" ? "训练资料齐全" : "营养资料齐全"}
            icon={k === "training" ? Dumbbell : Utensils}
            n={rows?.filter((s) => s[k].ready).length}
            total={rows?.length}
            hint={
              rows
                ? rows.filter((s) => !s[k].ready).length + " 人待补充"
                : "正在核对资料"
            }
            to="/coach/students"
          />
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.85fr)_minmax(310px,1fr)]">
        <section className="panel min-w-0">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2>
              资料待补充{" "}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                {missing?.length}
              </span>
            </h2>
            <div className="inline-flex rounded-lg bg-muted p-1">
              {(["all", "training", "nutrition"] as const).map((v, i) => (
                <Button
                  key={v}
                  variant="ghost"
                  size="xs"
                  aria-pressed={filter === v}
                  className="text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                  onClick={() => {
                    setFilter(v);
                    setPage(0);
                  }}
                >
                  {["全部", "训练", "营养"][i]}
                </Button>
              ))}
            </div>
          </div>
          <ErrorNotice error={list.error} />
          {list.isPending ? (
            <p role="status">正在读取学员档案…</p>
          ) : list.isError ? (
            <Button onClick={() => list.refetch()}>重新加载</Button>
          ) : !missing?.length ? (
            <div className="py-16 text-center text-muted-foreground">
              {rows?.length ? "暂无需要补充的资料" : "尚无指导中的学员"}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <div className="min-w-[420px]">
                  <div className="queue bg-surface text-xs text-muted-foreground">
                    <span>学员</span>
                    <span>训练资料</span>
                    <span>营养资料</span>
                  </div>
                  {missing.slice(index * 7, index * 7 + 7).map((s) => (
                    <Link
                      className="queue hover:bg-surface"
                      key={s.id}
                      to={
                        "/coach/students/" +
                        s.studentId +
                        "/profile?relationshipId=" +
                        s.id
                      }
                    >
                      <span className="flex min-w-0 items-center gap-3 font-medium">
                        <StudentFace name={s.name} />
                        <span className="truncate">{s.name}</span>
                      </span>
                      <Missing item={s.training} />
                      <Missing item={s.nutrition} />
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                      />
                    </Link>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <Link
                  to="/coach/students"
                  className="text-xs text-muted-foreground hover:underline"
                >
                  查看全部学员 →
                </Link>
                {missing.length > 7 && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!index}
                      onClick={() => setPage(index - 1)}
                    >
                      上一页
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={index * 7 + 7 >= missing.length}
                      onClick={() => setPage(index + 1)}
                    >
                      下一页
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
        <div className="grid min-w-0 gap-5">
          <Recent />
          <section className="panel">
            <div className="mb-3 flex items-center justify-between">
              <h2>学员复盘</h2>
              <ClipboardList
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
            </div>
            {rows?.length ? (
              <>
                <div className="mb-3 flex justify-between text-xs text-muted-foreground">
                  <span>近 7 日 · 已结束日期</span>
                  <div className="grid w-30 grid-cols-2 text-right">
                    <span title="训练完成率">训练完成</span>
                    <span title="饮食记录完整率">饮食齐全</span>
                  </div>
                </div>
                {[...rows]
                  .reverse()
                  .slice(review * 4, review * 4 + 4)
                  .map((s) => (
                    <Link
                      className="flex items-center gap-3 rounded-md py-2 hover:bg-surface"
                      key={s.id}
                      to={
                        "/coach/students/" +
                        s.studentId +
                        "/overview?relationshipId=" +
                        s.id
                      }
                    >
                      <StudentFace name={s.name} />
                      <span className="truncate">{s.name}</span>
                      <RecentExecution student={s} compact />
                    </Link>
                  ))}
                {rows.length > 4 && (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      第 {review + 1} / {Math.ceil(rows.length / 4)} 页
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={review === 0}
                        onClick={() => setReviewPage(review - 1)}
                      >
                        上一组
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={(review + 1) * 4 >= rows.length}
                        onClick={() => setReviewPage(review + 1)}
                      >
                        下一组
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <Link to="/coach/students">前往学员名单</Link>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
async function activePlans(
  studentId: string,
  relationshipId: string,
  day: string,
  signal: AbortSignal,
) {
  const current: Partial<Record<Version["kind"], Version>> = {};
  let cursor: string | undefined;
  do {
    const page: { items: Version[]; nextCursor: string | null } = checked(
      await api.GET("/api/v1/students/{studentId}/plan-versions", {
        signal,
        params: { path: { studentId }, query: { relationshipId, cursor } },
      }),
    );
    for (const v of page.items)
      if (
        v.effectiveFrom &&
        v.effectiveTo &&
        v.effectiveFrom <= day &&
        v.effectiveTo >= day
      )
        current[v.kind] = v;
    cursor = page.nextCursor ?? undefined;
  } while (cursor && !(current.training && current.nutrition));
  return current;
}
export function Overview() {
  const me = useLoaderData<Identity>();
  const { studentId = "" } = useParams();
  const [params] = useSearchParams();
  const rel = params.get("relationshipId") || undefined;
  const profile = useQuery({
    ...profileQuery(me.id, studentId, rel),
    refetchOnMount: false,
  });
  const relationshipId = profile.data?.relationshipId || rel;
  const today = businessToday();
  const stats = useQuery({
    ...progressQuery(me.id, studentId, 7, relationshipId),
    enabled: !!relationshipId,
  });
  const plans = useQuery({
    queryKey: ["active-plans", me.id, studentId, relationshipId, today],
    enabled: !!relationshipId,
    queryFn: ({ signal }) =>
      activePlans(studentId, relationshipId!, today, signal),
  });
  const cal = useQuery({
    queryKey: ["today", me.id, studentId, relationshipId, today],
    enabled: !!relationshipId,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          signal,
          params: {
            path: { studentId },
            query: { from: today, to: today, relationshipId },
          },
        }),
      ),
  });
  const error = profile.error ?? stats.error ?? plans.error ?? cal.error;
  if (error)
    return (
      <div className="card">
        <ErrorNotice error={error} />
        <Button onClick={() => location.reload()}>重新加载</Button>
      </div>
    );
  if (
    !profile.data ||
    !stats.data ||
    !cal.data ||
    !plans.data ||
    !relationshipId
  )
    return <p role="status">正在核对学员资料与执行记录…</p>;
  const { training, nutrition, period } = stats.data;
  const t = training.ended.plan,
    n = nutrition.ended.recordCompleteness;
  const url = (path: string) =>
    "/coach/students/" +
    studentId +
    "/" +
    path +
    "?relationshipId=" +
    relationshipId;
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1>学员概览</h1>
          <p className="mt-1.5 text-muted-foreground wrap-anywhere">
            {profile.data.goal.primaryGoal || "暂未填写主要目标"}
          </p>
        </div>
        <div className="flex gap-2">
          <OpenConversation relationshipId={relationshipId} />
          <Button asChild>
            <Link to={url("plans")}>
              <Plus aria-hidden="true" />
              制定计划
            </Link>
          </Button>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {(["training", "nutrition"] as const).map((k) => {
          const plan = plans.data[k],
            work = k === "training",
            Icon = work ? Dumbbell : Utensils;
          return (
            <section className="panel space-y-5" key={k}>
              <h2 className="flex items-center gap-2">
                <Icon aria-hidden="true" size={18} />
                {work ? "训练" : "营养"}
                <Badge variant="secondary" className="ml-auto">
                  今天
                </Badge>
              </h2>
              {plan ? (
                <Link
                  className="block truncate font-medium hover:underline"
                  to={"/coach/plan-versions/" + plan.id}
                >
                  {plan.name} · {plan.effectiveFrom} — {plan.effectiveTo} ↗
                </Link>
              ) : (
                <p className="text-muted-foreground">暂无生效计划</p>
              )}
              <div className="rounded-lg bg-surface p-4">
                <p className="mb-2 text-muted-foreground">
                  {work ? "已完成计划训练" : "已记录摄入"}
                </p>
                <strong className="text-2xl font-semibold">
                  {work
                    ? training.today.plan.scheduled
                      ? training.today.plan.completed +
                        " / " +
                        training.today.plan.scheduled +
                        " 次"
                      : "无安排"
                    : nutrition.today.actual
                      ? formatted(nutrition.today.actual.energyKcal, true) +
                        " kcal"
                      : "未记录"}
                </strong>
                <p className="mt-2 text-xs text-muted-foreground">
                  {work
                    ? "实际训练 " +
                      training.today.actual.workoutCount +
                      " 次 · " +
                      training.today.actual.savedSets +
                      " 组"
                    : nutrition.today.completeness === "missing"
                      ? "计划餐次尚未填写"
                      : completenessLabels[nutrition.today.completeness]}
                </p>
              </div>
              {work &&
                cal.data.actualWorkouts?.map((w) => (
                  <Link
                    key={w.id}
                    className="block hover:underline"
                    to={"/coach/workouts/" + w.id}
                  >
                    {w.title} · {statuses[w.status]} · {w.savedSets} 组 ↗
                  </Link>
                ))}
              <div className="flex items-center justify-between border-t pt-4">
                <span>{work ? "训练完成率" : "饮食记录完整率"} · 近 7 日</span>
                <strong className="text-xl">
                  {work
                    ? t.completionRate == null
                      ? "—"
                      : t.completionRate + "%"
                    : n.rate == null
                      ? "—"
                      : n.rate + "%"}
                </strong>
              </div>
              <p className="text-xs text-muted-foreground">
                {period.start} 至 {period.endedThrough} ·{" "}
                {work
                  ? "完成 " + t.completed + " / " + t.scheduled + " 次"
                  : "齐全 " + n.completeDays + " / " + n.scheduledDays + " 天"}
              </p>
              <Button variant="outline" asChild>
                <Link to={url(work ? "workouts" : "nutrition")}>
                  {work ? "查看实际训练" : "核对当日饮食"}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </section>
          );
        })}
      </div>
      <div className="card">
        <PreparationStatus profile={profile.data} editable={false} />
      </div>
    </section>
  );
}
