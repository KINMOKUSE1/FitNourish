import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Dumbbell,
  MessageSquareText,
  NotebookPen,
  Plus,
  UsersRound,
  Utensils,
} from "lucide-react";
import { Button } from "../../../preview/ui/button";
import { Card } from "../../../preview/ui/card";
import { Progress } from "../../../preview/ui/progress";
import { Avatar, AvatarFallback } from "../../../preview/ui/avatar";
import { Badge } from "../../../preview/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../preview/ui/popover";
import type { Student } from "../../../preview/roster";
import type { Identity } from "../../api";
import {
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../../requests";
import { inboxQuery, pollWhenVisible } from "../../messages/queries";
import { conversationDestination } from "../../messages/links";
import { businessToday } from "../../plans/types";
import { useRoster } from "../Students";
import { NoteSheet } from "../NoteSheet";
import { ExecutionOverview } from "./ExecutionOverview";

type PreparationKind = "training" | "nutrition";
const profileLink = (student: Student) =>
  "/coach/students/" +
  student.studentId +
  "/profile?relationshipId=" +
  student.id;
function Face({ name }: { name: string }) {
  return (
    <Avatar className="size-7">
      <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
    </Avatar>
  );
}
function PageButtons({
  page,
  total,
  onPage,
  label,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
  label: string;
}) {
  return (
    <div className="dashboard-pagination">
      <span>
        {page + 1} / {Math.max(1, total)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label + "上一组"}
        disabled={page === 0}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label + "下一组"}
        disabled={page + 1 >= total}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
function Preparation({
  student,
  kind,
}: {
  student: Student;
  kind: PreparationKind;
}) {
  const value = student[kind];
  if (value.ready)
    return (
      <span className="dashboard-ready" title="资料齐全">
        <Check size={15} aria-hidden="true" />
        <span className="sr-only">资料齐全</span>
      </span>
    );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="dashboard-missing-trigger">
          <CircleDashed size={14} aria-hidden="true" />缺{" "}
          {value.missingFields.length} 项
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="desk w-60">
        <p className="mb-3 text-sm font-medium">
          {student.name} · {kind === "training" ? "训练" : "营养"}资料
        </p>
        <ul className="mb-3 grid gap-2 text-xs text-muted-foreground">
          {value.missingFields.map((field) => (
            <li key={field.path}>{field.label}</li>
          ))}
        </ul>
        <Button asChild variant="outline" size="sm">
          <Link to={profileLink(student)}>
            查看档案
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      </PopoverContent>
    </Popover>
  );
}
function PreparationSummary({ students }: { students: Student[] }) {
  return (
    <Card className="dashboard-card gap-0 py-0 shadow-none">
      <header className="dashboard-card-heading">
        <h2>资料概况</h2>
        <Link to="/coach/students" aria-label="查看学员名单">
          <UsersRound size={16} aria-hidden="true" />
        </Link>
      </header>
      <div className="dashboard-preparation-summary">
        {(["training", "nutrition"] as const).map((kind) => {
          const ready = students.filter(
            (student) => student[kind].ready,
          ).length;
          const Icon = kind === "training" ? Dumbbell : Utensils;
          return (
            <div key={kind}>
              <div>
                <span>
                  <Icon size={14} aria-hidden="true" />
                  {kind === "training" ? "训练" : "营养"}
                </span>
                <strong>
                  {ready}
                  <small> / {students.length}</small>
                </strong>
              </div>
              <Progress
                className="h-1"
                aria-label={
                  (kind === "training" ? "训练" : "营养") + "资料齐全比例"
                }
                value={students.length ? (ready / students.length) * 100 : 0}
              />
            </div>
          );
        })}
      </div>
    </Card>
  );
}
function PreparationQueue({
  students,
  onNote,
}: {
  students: Student[];
  onNote: (id: string) => void;
}) {
  const [filter, setFilter] = useState<"all" | PreparationKind>("all");
  const [page, setPage] = useState(0);
  const missingCount = (student: Student) =>
    student.training.missingFields.length +
    student.nutrition.missingFields.length;
  const rows = students
    .filter((student) =>
      filter === "all"
        ? !student.training.ready || !student.nutrition.ready
        : !student[filter].ready,
    )
    .sort(
      (a, b) =>
        missingCount(b) - missingCount(a) ||
        a.name.localeCompare(b.name, "zh-CN"),
    );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(rows.length / 4) - 1),
  );
  return (
    <Card className="dashboard-card dashboard-followups gap-0 py-0 shadow-none">
      <header className="dashboard-card-heading">
        <div>
          <h2>资料跟进</h2>
          <span>{rows.length} 人</span>
        </div>
        <div className="dashboard-queue-filter" aria-label="资料跟进范围">
          {(
            [
              ["all", "全部"],
              ["training", "训练"],
              ["nutrition", "营养"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              variant="ghost"
              size="sm"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </header>
      <div className="dashboard-followup-columns">
        <span>学员</span>
        <span>训练资料</span>
        <span>营养资料</span>
        <span className="sr-only">操作</span>
      </div>
      {rows.slice(currentPage * 4, currentPage * 4 + 4).map((student) => (
        <div key={student.id} className="dashboard-followup-row">
          <Link to={profileLink(student)} className="dashboard-person-link">
            <Face name={student.name} />
            <span>
              <strong>{student.name}</strong>
              <small>{student.experience || "经验未填写"}</small>
            </span>
          </Link>
          <Preparation student={student} kind="training" />
          <Preparation student={student} kind="nutrition" />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={"编辑" + student.name + "的私人备注"}
            title="私人备注"
            onClick={() => onNote(student.id)}
          >
            <NotebookPen aria-hidden="true" />
          </Button>
        </div>
      ))}
      {!rows.length && (
        <div className="dashboard-inline-empty">
          <Check size={18} aria-hidden="true" />
          <span>当前资料已齐全</span>
        </div>
      )}
      <footer className="dashboard-card-footer">
        <span>按缺项数量排列</span>
        <PageButtons
          page={currentPage}
          total={Math.ceil(rows.length / 4)}
          onPage={setPage}
          label="资料跟进"
        />
      </footer>
    </Card>
  );
}
function RecentMessages() {
  const me = useLoaderData<Identity>();
  const query = useInfiniteQuery({
    ...inboxQuery(me.id),
    refetchInterval: pollWhenVisible,
  });
  useRefreshOnFocus(query.refetch);
  const rows = isAccessFailure(query.error)
    ? []
    : (query.data?.pages
        .flatMap((page) => page.items)
        .filter((item) => !!item.lastMessage)
        .slice(0, 5) ?? []);
  const { fetchNextPage } = query;
  useEffect(() => {
    if (
      rows.length < 5 &&
      query.hasNextPage &&
      !query.isFetching &&
      !query.error
    )
      void fetchNextPage();
  }, [
    rows.length,
    query.hasNextPage,
    query.isFetching,
    query.error,
    fetchNextPage,
  ]);
  return (
    <Card className="dashboard-card dashboard-recent gap-0 py-0 shadow-none">
      <header className="dashboard-card-heading">
        <h2>近期沟通</h2>
        <Button asChild variant="ghost" size="icon-sm">
          <Link to="/coach/messages" aria-label="查看消息中心">
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      </header>
      <ErrorNotice error={query.error} />
      {query.isPending && (
        <p role="status" className="dashboard-inline-empty">
          正在读取消息…
        </p>
      )}
      {!query.isPending &&
        !query.error &&
        !query.hasNextPage &&
        !rows.length && (
          <div className="dashboard-inline-empty">
            <MessageSquareText size={20} aria-hidden="true" />
            <span>暂无消息</span>
          </div>
        )}
      {rows.map((row) => {
        const date = new Date(row.lastMessage!.createdAt);
        const sameDay =
          date.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" }) ===
          new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
        const Icon =
          row.kind === "private"
            ? MessageSquareText
            : row.workoutLogId
              ? Dumbbell
              : Utensils;
        return (
          <Link
            className="dashboard-message"
            key={row.id}
            to={conversationDestination("coach", row)}
          >
            <Face name={row.studentName} />
            <div>
              <div className="dashboard-message-title">
                <strong>{row.studentName}</strong>
                <time dateTime={row.lastMessage!.createdAt}>
                  {date.toLocaleString("zh-CN", {
                    timeZone: "Asia/Shanghai",
                    ...(sameDay
                      ? { hour: "2-digit", minute: "2-digit" }
                      : { month: "numeric", day: "numeric" }),
                  })}
                </time>
              </div>
              <span className="dashboard-message-context">
                <Icon size={12} aria-hidden="true" />
                {row.kind === "private"
                  ? "私聊"
                  : [row.recordDay?.slice(5).replace("-", "/"), row.recordLabel]
                      .filter(Boolean)
                      .join(" ")}
              </span>
              <p>{row.lastMessage!.body}</p>
            </div>
            {row.unreadCount > 0 && (
              <Badge aria-label={row.unreadCount + "条未读"}>
                {row.unreadCount}
              </Badge>
            )}
          </Link>
        );
      })}
      <footer className="dashboard-recent-footer">
        <Link to="/coach/messages">
          进入消息中心
          <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </footer>
    </Card>
  );
}
export function CoachDashboard() {
  const me = useLoaderData<Identity>();
  const roster = useRoster();
  const students = useMemo(
    () =>
      roster.error
        ? []
        : [...(roster.data?.students ?? [])].sort((a, b) =>
            a.name.localeCompare(b.name, "zh-CN"),
          ),
    [roster.data, roster.error],
  );
  const [group, setGroup] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const currentGroup = Math.min(
    group,
    Math.max(0, Math.ceil(students.length / 4) - 1),
  );
  const selectedStudents = students.slice(
    currentGroup * 4,
    currentGroup * 4 + 4,
  );
  return (
    <section className="coach-dashboard">
      <header className="dashboard-heading">
        <div>
          <h1>工作台</h1>
          <span>
            {roster.isPending || roster.error ? "—" : students.length}{" "}
            位指导中学员
          </span>
        </div>
        <div>
          <time dateTime={businessToday()}>
            {new Date(businessToday() + "T12:00:00+08:00").toLocaleDateString(
              "zh-CN",
              {
                month: "long",
                day: "numeric",
                weekday: "long",
                timeZone: "Asia/Shanghai",
              },
            )}
          </time>
          <Button asChild variant="outline" size="sm">
            <Link to="/coach/invitations">
              <Plus aria-hidden="true" />
              邀请学员
            </Link>
          </Button>
        </div>
      </header>
      <ErrorNotice error={roster.error} />
      {roster.error && (
        <Button variant="outline" onClick={() => void roster.refetch()}>
          重新读取学员
        </Button>
      )}
      {roster.isPending && (
        <p role="status" className="dashboard-inline-empty">
          正在读取工作台…
        </p>
      )}
      {!roster.error && !roster.isPending && (
        <div className="dashboard-columns">
          <div className="dashboard-primary-column">
            {students.length > 0 ? (
              <>
                <div className="dashboard-group-picker">
                  <div className="dashboard-group-avatars">
                    {selectedStudents.map((student) => (
                      <span key={student.id} title={student.name}>
                        <Face name={student.name} />
                      </span>
                    ))}
                    <span>本组 {selectedStudents.length} 人</span>
                  </div>
                  <PageButtons
                    page={currentGroup}
                    total={Math.ceil(students.length / 4)}
                    onPage={setGroup}
                    label="执行概览"
                  />
                </div>
                <ExecutionOverview students={selectedStudents} actor={me.id} />
                <PreparationQueue students={students} onNote={setNote} />
              </>
            ) : (
              <Card className="dashboard-card gap-0 py-0 shadow-none">
                <div className="dashboard-new-cohort">
                  <UsersRound size={28} aria-hidden="true" />
                  <h2>开始指导第一位学员</h2>
                  <Button asChild>
                    <Link to="/coach/invitations">
                      邀请学员
                      <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </Card>
            )}
          </div>
          <aside
            className="dashboard-secondary-column"
            aria-label="沟通与资料概况"
          >
            <RecentMessages />
            <PreparationSummary students={students} />
          </aside>
        </div>
      )}
      <NoteSheet relationshipId={note} close={() => setNote(null)} />
    </section>
  );
}
