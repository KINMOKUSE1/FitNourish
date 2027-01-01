import { lazy, Suspense, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  CircleDashed,
  Dumbbell,
  Flame,
  NotebookPen,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Target,
  Utensils,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardAction,
  CardContent,
} from "../../preview/ui/card";
import { Button } from "../../preview/ui/button";
import { Progress } from "../../preview/ui/progress";
import { Separator } from "../../preview/ui/separator";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "../../preview/ui/tooltip";
import {
  goalsQuery,
  privateNoteQuery,
  recentMeasurementsQuery,
} from "../private-queries";
import { ErrorNotice } from "../requests";
import { OpenConversation } from "../messages/Entry";
import { completenessLabels } from "../progress/labels";
import { formatted } from "../plans/nutrition-types";
import { fields, type Profile } from "../profiles/fields";
import type { components } from "../api.generated";
import type { Version } from "../plans/types";
import { WeeklyActivity } from "./WeeklyActivity";
import { NoteSheet } from "./NoteSheet";
import { SwitchStudent } from "./Students";

const CompletionRing = lazy(() =>
  import("./charts/CompletionRing").then((module) => ({
    default: module.CompletionRing,
  })),
);
const MiniTrend = lazy(() =>
  import("./charts/MiniTrend").then((module) => ({
    default: module.MiniTrend,
  })),
);
type Data = components["schemas"]["ProgressView"];
type LinkFor = (page: string, day?: string) => string;
function CardLink({ to, label }: { to: string; label: string }) {
  return (
    <CardAction>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button asChild size="icon-sm" variant="ghost">
            <Link to={to} aria-label={label}>
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </CardAction>
  );
}
function ExecutionSummary({
  kind,
  data,
  plan,
  link,
}: {
  kind: "training" | "nutrition";
  data: Data;
  plan?: Version;
  link: LinkFor;
}) {
  const training = kind === "training";
  const Icon = training ? Dumbbell : Utensils;
  const t = data.training,
    n = data.nutrition;
  const numerator = training
    ? t.ended.plan.completed
    : n.ended.recordCompleteness.completeDays;
  const denominator = training
    ? t.ended.plan.scheduled
    : n.ended.recordCompleteness.scheduledDays;
  const rate = training
    ? t.ended.plan.completionRate
    : n.ended.recordCompleteness.rate;
  const todayValue = training
    ? t.today.plan.scheduled
      ? t.today.plan.completed + " / " + t.today.plan.scheduled
      : t.today.actual.workoutCount || "—"
    : n.today.actual
      ? formatted(n.today.actual.energyKcal, true)
      : "—";
  return (
    <Card className="overview-card execution-summary">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          <Icon size={17} aria-hidden="true" />
          {training ? "训练" : "营养"}
        </CardTitle>
        <CardLink
          to={link(training ? "workouts" : "nutrition")}
          label={training ? "查看训练记录" : "查看每日营养"}
        />
      </CardHeader>
      <CardContent>
        <div className="execution-figures">
          <div className="execution-today">
            <span>{training ? "今日训练" : "今日已记录"}</span>
            <strong>
              {todayValue}
              <small>{training ? "次" : "kcal"}</small>
            </strong>
            <p>
              {training
                ? t.today.plan.scheduled
                  ? "计划训练完成"
                  : t.today.actual.workoutCount
                    ? "自主训练"
                    : "今日无安排"
                : n.today.targets
                  ? "目标 " +
                    formatted(n.today.targets.energyKcal, true) +
                    " kcal"
                  : completenessLabels[n.today.completeness]}
            </p>
          </div>
          <div
            className="execution-week"
            title={
              "统计区间：" +
              data.period.start +
              " 至 " +
              data.period.endedThrough
            }
          >
            <Suspense
              fallback={<Skeleton className="size-[76px] rounded-full" />}
            >
              <CompletionRing
                value={rate}
                label={training ? "近7日训练完成率" : "近7日饮食记录齐全率"}
              />
            </Suspense>
            <span>
              {training ? "近7日完成" : "近7日齐全"}
              <small>
                {numerator} / {denominator} {training ? "次" : "天"}
              </small>
            </span>
          </div>
        </div>
        <div className="execution-bottom">
          <span>
            {training ? (
              <>
                <Flame size={14} aria-hidden="true" />
                连续完成 {t.ended.plan.streak} 日
              </>
            ) : (
              <>
                <Utensils size={14} aria-hidden="true" />
                {completenessLabels[n.today.completeness]}
              </>
            )}
          </span>
          {plan ? (
            <Link
              to={"/coach/plan-versions/" + plan.id}
              title={
                plan.name +
                " · " +
                plan.effectiveFrom +
                " — " +
                plan.effectiveTo
              }
            >
              {plan.name}
              <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          ) : (
            <Link to={link("plans")}>
              安排计划
              <ArrowUpRight size={12} aria-hidden="true" />
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
function MetricSnapshots({
  actor,
  studentId,
  relationshipId,
  to,
}: {
  actor: string;
  studentId: string;
  relationshipId: string;
  to: string;
}) {
  const query = useQuery(
    recentMeasurementsQuery(actor, studentId, relationshipId),
  );
  const definitions = [
    ["weight_kg", "体重", "kg"],
    ["waist_cm", "腰围", "cm"],
    ["body_fat_percent", "体脂率", "%"],
    ["hip_cm", "臀围", "cm"],
    ["chest_cm", "胸围", "cm"],
  ] as const;
  const groups = definitions
    .map(([metric, name, unit]) => ({
      metric,
      name,
      unit,
      items: (query.data?.items ?? [])
        .filter((item) => item.metric === metric)
        .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt)),
    }))
    .filter((group) => group.items.length > 0)
    .slice(0, 2);
  return (
    <Card className="overview-card metric-snapshots">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          <Ruler size={16} aria-hidden="true" />
          体测趋势
        </CardTitle>
        <CardLink to={to} label="查看体测与目标" />
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-28 w-full" />
        ) : query.error ? (
          <ErrorNotice error={query.error} />
        ) : groups.length ? (
          <div className="metric-snapshot-grid">
            {groups.map((group) => {
              const latest = group.items.at(-1)!;
              const first = group.items[0];
              const delta =
                group.items.length > 1
                  ? Math.round((latest.value - first.value) * 10) / 10
                  : null;
              return (
                <Link to={to} className="metric-snapshot" key={group.metric}>
                  <div>
                    <span>{group.name}</span>
                    <time>
                      {new Date(latest.measuredAt).toLocaleDateString("zh-CN", {
                        timeZone: "Asia/Shanghai",
                        month: "numeric",
                        day: "numeric",
                      })}
                    </time>
                  </div>
                  <div>
                    <strong>
                      {latest.value}
                      <small>{group.unit}</small>
                    </strong>
                    {delta != null && (
                      <span
                        className="metric-delta"
                        title={
                          "区间变化：" +
                          new Date(first.measuredAt).toLocaleDateString(
                            "zh-CN",
                            { timeZone: "Asia/Shanghai" },
                          ) +
                          " 至 " +
                          new Date(latest.measuredAt).toLocaleDateString(
                            "zh-CN",
                            { timeZone: "Asia/Shanghai" },
                          )
                        }
                      >
                        {delta > 0 ? "+" : ""}
                        {delta} {group.unit}
                      </span>
                    )}
                  </div>
                  <Suspense fallback={<Skeleton className="h-[58px] w-full" />}>
                    <MiniTrend
                      items={group.items}
                      label={group.name}
                      unit={group.unit}
                    />
                  </Suspense>
                </Link>
              );
            })}
          </div>
        ) : (
          <Link to={to} className="overview-empty-line">
            <Scale size={20} aria-hidden="true" />
            <span>尚无测量记录</span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
function GoalSnapshot({
  actor,
  studentId,
  relationshipId,
  fallback,
  to,
}: {
  actor: string;
  studentId: string;
  relationshipId: string;
  fallback?: string | null;
  to: string;
}) {
  const query = useInfiniteQuery(goalsQuery(actor, studentId, relationshipId));
  const page = query.data?.pages[0];
  const summary = page?.summary;
  const goal = page?.current;
  return (
    <Card className="overview-card goal-snapshot">
      <CardHeader>
        <CardTitle role="heading" aria-level={2}>
          <Target size={16} aria-hidden="true" />
          阶段目标
        </CardTitle>
        <CardLink to={to} label="查看阶段与目标" />
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : query.error ? (
          <ErrorNotice error={query.error} />
        ) : (
          <>
            <p className="goal-snapshot-title">
              {goal?.primaryGoal || fallback || "尚未填写目标"}
            </p>
            {summary?.progressPercent != null && (
              <div className="goal-snapshot-progress">
                <div>
                  <span>目标进度</span>
                  <strong>
                    {formatted(summary.progressPercent)}
                    <small>%</small>
                  </strong>
                </div>
                <Progress
                  value={Math.min(100, Math.max(0, summary.progressPercent))}
                  aria-label="阶段目标进度"
                />
              </div>
            )}
            {summary?.targetKg != null && (
              <div className="goal-snapshot-weights">
                <span>
                  当前 <b>{summary.latestKg ?? "—"}</b> kg
                </span>
                <span>
                  目标 <b>{summary.targetKg}</b> kg
                </span>
              </div>
            )}
            {summary?.daysRemaining != null && (
              <div className="goal-countdown">
                <CalendarClock size={18} aria-hidden="true" />
                <span>
                  {summary.daysRemaining >= 0 ? "距离截止" : "已过截止"}
                  <small>{goal?.deadline}</small>
                </span>
                <strong>
                  {Math.abs(summary.daysRemaining)}
                  <small>天</small>
                </strong>
              </div>
            )}
            {!goal && <span className="overview-muted">尚未开始阶段</span>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
export function OverviewDashboard({
  actor,
  studentId,
  relationshipId,
  profile,
  data,
  plans,
  calendar,
}: {
  actor: string;
  studentId: string;
  relationshipId: string;
  profile: Profile;
  data: Data;
  plans: Partial<Record<Version["kind"], Version>>;
  calendar: components["schemas"]["CalendarView"];
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const note = useQuery(privateNoteQuery(actor, relationshipId));
  const link: LinkFor = (page, day) => {
    const params = new URLSearchParams({ relationshipId });
    if (day) params.set("day", day);
    return "/coach/students/" + studentId + "/" + page + "?" + params;
  };
  const experience = fields.training.find(
    (field) => field.name === "experience",
  );
  const trainingValues = profile.training as Record<string, unknown>;
  const experienceValue = experience?.options?.find(
    ([value]) => value === trainingValues.experience,
  )?.[1];
  return (
    <TooltipProvider delayDuration={250}>
      <section className="overview-page">
        <header className="overview-page-heading">
          <div className="overview-student-heading">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button asChild variant="ghost" size="icon-sm">
                  <Link to="/coach/students" aria-label="返回学员名单">
                    <ArrowLeft aria-hidden="true" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>返回学员名单</TooltipContent>
            </Tooltip>
            <h1>学员概览</h1>
            <Separator orientation="vertical" className="mx-1 shrink-0 data-[orientation=vertical]:h-5" />
            <SwitchStudent
              id={studentId}
              section="overview"
              name={profile.basic.displayName || "未填姓名"}
              placement="heading"
            />
          </div>
          <div>
            <OpenConversation relationshipId={relationshipId} />
            <Button asChild>
              <Link to={link("plans")}>
                <Plus aria-hidden="true" />
                制定计划
              </Link>
            </Button>
          </div>
        </header>
        <div className="overview-layout">
          <div className="overview-primary">
            <div className="overview-execution-grid">
              {(["training", "nutrition"] as const).map((kind) => (
                <ExecutionSummary
                  key={kind}
                  kind={kind}
                  data={data}
                  plan={plans[kind]}
                  link={link}
                />
              ))}
            </div>
            <WeeklyActivity data={data} link={link} />
            <MetricSnapshots
              actor={actor}
              studentId={studentId}
              relationshipId={relationshipId}
              to={link("body")}
            />
            {!!calendar.actualWorkouts?.length && (
              <div className="overview-recent-workouts">
                <span>今日训练</span>
                {calendar.actualWorkouts.map((workout) => (
                  <Link key={workout.id} to={"/coach/workouts/" + workout.id}>
                    <Dumbbell size={14} aria-hidden="true" />
                    {workout.title}
                    <small>{workout.savedSets} 组</small>
                    <ArrowUpRight size={12} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            )}
          </div>
          <aside className="overview-secondary">
            <GoalSnapshot
              actor={actor}
              studentId={studentId}
              relationshipId={relationshipId}
              fallback={profile.goal.primaryGoal}
              to={link("body")}
            />
            <Card className="overview-card note-snapshot">
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  <NotebookPen size={16} aria-hidden="true" />
                  私人备注
                </CardTitle>
                <CardAction>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="编辑私人备注"
                    onClick={() => setNoteOpen(true)}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                {note.isPending ? (
                  <Skeleton className="h-16 w-full" />
                ) : note.error ? (
                  <ErrorNotice error={note.error} />
                ) : note.data?.body ? (
                  <button
                    type="button"
                    className="note-snapshot-body"
                    onClick={() => setNoteOpen(true)}
                  >
                    {note.data.body}
                  </button>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setNoteOpen(true)}
                  >
                    <Plus aria-hidden="true" />
                    添加备注
                  </Button>
                )}
              </CardContent>
            </Card>
            <Card className="overview-card profile-snapshot">
              <CardHeader>
                <CardTitle role="heading" aria-level={2}>
                  <CircleDashed size={16} aria-hidden="true" />
                  学员档案
                </CardTitle>
                <CardLink to={link("profile")} label="查看学员档案" />
              </CardHeader>
              <CardContent>
                {experienceValue && (
                  <span className="overview-muted">{experienceValue}</span>
                )}
                {(["training", "nutrition"] as const).map((kind) => {
                  const item = profile.readiness[kind];
                  return (
                    <Tooltip key={kind}>
                      <TooltipTrigger asChild>
                        <Link
                          className="profile-snapshot-row"
                          to={link("profile")}
                        >
                          <span>
                            {kind === "training" ? (
                              <Dumbbell size={14} aria-hidden="true" />
                            ) : (
                              <Utensils size={14} aria-hidden="true" />
                            )}
                            {kind === "training" ? "训练资料" : "营养资料"}
                          </span>
                          <span>
                            {item.ready ? (
                              <Check size={15} aria-label="已齐全" />
                            ) : (
                              <>
                                <CircleDashed size={13} aria-hidden="true" />缺{" "}
                                {item.missingFields.length} 项
                              </>
                            )}
                          </span>
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent>
                        {item.ready
                          ? "资料已齐全"
                          : item.missingFields
                              .map((field) => field.label)
                              .join("、")}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </CardContent>
            </Card>
          </aside>
        </div>
        <NoteSheet
          relationshipId={noteOpen ? relationshipId : null}
          close={() => setNoteOpen(false)}
        />
      </section>
    </TooltipProvider>
  );
}
