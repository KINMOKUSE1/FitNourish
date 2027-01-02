import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { Tabs } from "radix-ui";
import { zhCN } from "react-day-picker/locale";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Plus,
  Utensils,
} from "lucide-react";
import { Calendar, CalendarDayButton } from "../../preview/ui/calendar";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { addDays, businessToday, weekStart } from "../plans/types";
import { statuses } from "../workouts/status";
import { studentCalendarQuery, studentDayQuery } from "./queries";
import {
  dateKey,
  localDate,
  planState,
  requestedDay,
  shortDay,
} from "./plan-display";
import { ExercisePicture } from "./ExercisePicture";
import { LibraryPicture } from "./LibraryPicture";
import { WorkoutPreview } from "./WorkoutPreview";
import { nutrientNumber } from "./NutritionSummary";
type Workout = components["schemas"]["WorkoutView"];
export function StudentCalendar() {
  const me = useLoaderData<Identity>();
  const [params, setParams] = useSearchParams();
  const day = requestedDay(params.get("day")),
    today = businessToday();
  const tab = params.get("view") === "plans" ? "plans" : "schedule";
  const [month, setMonth] = useState(() => localDate(day));
  const [preview, setPreview] = useState<Workout>();
  const [previousDay, setPreviousDay] = useState(day);
  if (previousDay !== day) {
    setPreviousDay(day);
    setMonth(localDate(day));
    setPreview(undefined);
  }
  const from = weekStart(
    dateKey(new Date(month.getFullYear(), month.getMonth(), 1)),
  );
  const to = addDays(from, 41);
  const monthQuery = useQuery({
    ...studentCalendarQuery(me.id, from, to),
    enabled: tab === "schedule",
  });
  const selected = useQuery({
    ...studentDayQuery(me.id, day),
    enabled: tab === "schedule",
  });
  useRefreshOnFocus(monthQuery.refetch, tab === "schedule");
  useRefreshOnFocus(selected.refetch, tab === "schedule");
  const monthData = !isAccessFailure(monthQuery.error)
    ? monthQuery.data
    : undefined;
  const data = !isAccessFailure(selected.error) ? selected.data : undefined;
  const trainingDays = new Set([
    ...(monthData?.items
      .filter((i) => i.kind === "training")
      .map((i) => i.day) ?? []),
    ...(monthData?.actualWorkouts?.map((i) => i.day) ?? []),
  ]);
  const nutritionDays = new Set([
    ...(monthData?.items
      .filter((i) => i.kind === "nutrition")
      .map((i) => i.day) ?? []),
    ...(monthData?.actualNutrition?.map((i) => i.day) ?? []),
  ]);
  const workouts =
    data?.items.flatMap((i) =>
      i.kind === "training"
        ? i.workouts.map((workout) => ({
            workout,
            versionId: i.versionId,
            actual: i.actual?.find((a) => a.slotId === workout.id),
          }))
        : [],
    ) ?? [];
  const extras =
    data?.actualWorkouts?.filter(
      (a) => !workouts.some((w) => w.actual?.id === a.id),
    ) ?? [];
  const meals = data?.items.filter((i) => i.kind === "nutrition") ?? [];
  const actualNutrition = data?.actualNutrition?.find((n) => n.day === day);
  const choose = (next: string) => {
    setPreview(undefined);
    setParams({ day: next });
  };
  return (
    <div className="student-calendar-page">
      <div className="student-section-line student-mobile-title">
        <h1>日历与计划</h1>
        <Button variant="ghost" size="sm" onClick={() => choose(today)}>
          回到今天
        </Button>
      </div>
      <Tabs.Root
        value={tab}
        onValueChange={(view) =>
          setParams({ day, ...(view === "plans" ? { view } : {}) })
        }
      >
        <Tabs.List className="student-segmented" aria-label="日历与计划视图">
          <Tabs.Trigger value="schedule">
            <CalendarDays size={17} />
            我的日历
          </Tabs.Trigger>
          <Tabs.Trigger value="plans">
            <Dumbbell size={17} />
            教练计划
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="schedule">
          <section className="student-month-card" aria-label="月历">
            <Calendar
              mode="single"
              required
              selected={localDate(day)}
              onSelect={(date) => date && choose(dateKey(date))}
              month={month}
              onMonthChange={setMonth}
              today={localDate(today)}
              locale={zhCN}
              weekStartsOn={1}
              fixedWeeks
              className="student-month w-full bg-transparent p-0 [--cell-size:2.5rem]"
              classNames={{
                root: "w-full",
                month: "flex w-full flex-col gap-2",
                caption_label: "text-base font-semibold",
                day: "relative w-full p-0 text-center",
                week: "mt-1 flex w-full",
              }}
              formatters={{
                formatCaption: (date) =>
                  new Intl.DateTimeFormat("zh-CN", {
                    year: "numeric",
                    month: "long",
                  }).format(date),
              }}
              modifiers={{
                training: (date) => trainingDays.has(dateKey(date)),
                nutrition: (date) => nutritionDays.has(dateKey(date)),
              }}
              labels={{
                labelDayButton: (date, modifiers) =>
                  `${dateKey(date)}${modifiers.today ? "，今天" : ""}${modifiers.training ? "，有训练" : ""}${modifiers.nutrition ? "，有饮食安排或记录" : ""}`,
              }}
              components={{
                DayButton: ({ children, ...props }) => (
                  <CalendarDayButton
                    {...props}
                    className="h-11 min-w-0 flex-col gap-1 text-sm"
                  >
                    {children}
                    <span className="student-calendar-dots" aria-hidden="true">
                      {props.modifiers.training && <i />}
                      {props.modifiers.nutrition && <i className="nutrition" />}
                    </span>
                  </CalendarDayButton>
                ),
              }}
            />
            <div className="student-calendar-legend">
              <span>
                <i />
                训练
              </span>
              <span>
                <i className="nutrition" />
                饮食
              </span>
              <small>
                {monthQuery.isFetching ? "更新安排中…" : "计划与记录"}
              </small>
            </div>
            {monthQuery.error && (
              <div className="student-calendar-notice">
                <ErrorNotice error={monthQuery.error} />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void monthQuery.refetch()}
                >
                  重新加载月历
                </Button>
              </div>
            )}
          </section>
          <section className="student-agenda" aria-label="所选日期的安排">
            <div className="student-section-line">
              <h2>
                {shortDay(day)}
                <span className="student-day-relative">
                  {day === today
                    ? "今天"
                    : new Intl.DateTimeFormat("zh-CN", {
                        weekday: "long",
                      }).format(localDate(day))}
                </span>
              </h2>
              <div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="前一天"
                  onClick={() => choose(addDays(day, -1))}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="后一天"
                  onClick={() => choose(addDays(day, 1))}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <ErrorNotice error={selected.error} />
            {selected.error && (
              <Button variant="outline" onClick={() => void selected.refetch()}>
                重新加载当天安排
              </Button>
            )}
            {selected.isPending && (
              <Skeleton className="h-40 w-full rounded-2xl" />
            )}
            {workouts.map(({ workout, actual, versionId }) => (
              <article className="student-agenda-card" key={workout.id}>
                <div className="student-agenda-heading">
                  <span className="student-agenda-kind">
                    <Dumbbell size={17} />
                    训练
                  </span>
                  <span className="student-status-pill">
                    {actual
                      ? statuses[actual.status]
                      : day > today
                        ? "待开始"
                        : "待记录"}
                  </span>
                </div>
                <button
                  type="button"
                  className="student-agenda-workout"
                  onClick={() => setPreview(workout)}
                >
                  <div className="student-agenda-art">
                    {workout.exercises.slice(0, 2).map((e) => (
                      <ExercisePicture key={e.exerciseOrder} name={e.name} />
                    ))}
                  </div>
                  <div>
                    <h3>{workout.title}</h3>
                    <p>
                      {workout.exercises.length} 个动作 ·{" "}
                      {workout.exercises.reduce((n, e) => n + e.sets.length, 0)}{" "}
                      组{actual ? ` · 已记 ${actual.savedSets} 组` : ""}
                    </p>
                  </div>
                  <ChevronRight size={18} />
                </button>
                <div className="student-agenda-footer">
                  <Link
                    to={`/student/plan-versions/${versionId}?day=${day}&from=calendar`}
                  >
                    查看整份计划
                  </Link>
                  <Button size="sm" onClick={() => setPreview(workout)}>
                    {actual
                      ? actual.status === "in_progress"
                        ? "继续训练"
                        : "查看记录"
                      : day > today
                        ? "预览动作"
                        : "准备训练"}
                    <ArrowRight size={16} />
                  </Button>
                </div>
              </article>
            ))}
            {extras.map((record) => (
              <Link
                className="student-record-link student-agenda-extra"
                key={record.id}
                to={`/student/workouts/${record.id}?from=calendar&day=${day}`}
              >
                <Dumbbell size={20} />
                <div>
                  <strong>{record.title}</strong>
                  <span>
                    {statuses[record.status]} · 已记 {record.savedSets} 组
                  </span>
                </div>
                <ChevronRight size={18} />
              </Link>
            ))}
            {data && !workouts.length && !extras.length && (
              <div className="student-rest-card">
                <Dumbbell size={25} />
                <div>
                  <h3>给身体留一点恢复时间</h3>
                  <p>当天没有安排训练</p>
                </div>
                {day <= today && (
                  <Button variant="outline" size="icon" asChild>
                    <Link to="/student/workouts/new" aria-label="自主记录训练">
                      <Plus size={20} />
                    </Link>
                  </Button>
                )}
              </div>
            )}
            {meals.map((item) => (
              <article className="student-agenda-card" key={item.versionId}>
                <div className="student-agenda-heading">
                  <span className="student-agenda-kind nutrition">
                    <Utensils size={17} />
                    饮食安排
                  </span>
                  <span className="student-status-pill">
                    {item.actual?.confirmed
                      ? "已记全"
                      : item.actual?.recordedMeals
                        ? `已记录 ${item.actual.recordedMeals} 餐`
                        : day > today
                          ? "待开始"
                          : "待记录"}
                  </span>
                </div>
                <div className="student-agenda-energy">
                  <Flame size={19} />
                  <strong>
                    {nutrientNumber(item.nutrition.targets.energyKcal, true)}
                  </strong>
                  <span>kcal 每日目标</span>
                </div>
                <div className="student-agenda-meals">
                  {item.nutrition.meals.map((meal) => (
                    <Link
                      key={meal.id}
                      to={`/student/nutrition?day=${day}&from=calendar#meal-${meal.id}`}
                    >
                      <LibraryPicture
                        name={meal.items[0]?.name ?? ""}
                        kind="food"
                        className="student-calendar-food"
                      />
                      <span>{meal.name}</span>
                    </Link>
                  ))}
                </div>
                <div className="student-agenda-footer">
                  <Link
                    to={`/student/plan-versions/${item.versionId}?day=${day}&from=calendar`}
                  >
                    查看整份计划
                  </Link>
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/student/nutrition?day=${day}&from=calendar`}>
                      {day > today ? "查看餐单" : "饮食日志"}
                      <ChevronRight size={16} />
                    </Link>
                  </Button>
                </div>
              </article>
            ))}
            {data && !meals.length && (
              <Link
                className="student-record-link student-agenda-extra"
                to={`/student/nutrition?day=${day}&from=calendar`}
              >
                <Utensils size={20} />
                <div>
                  <strong>
                    {actualNutrition
                      ? "当天饮食记录"
                      : "按自己的节奏吃好每一餐"}
                  </strong>
                  <span>
                    {actualNutrition
                      ? `已记录 ${nutrientNumber(actualNutrition.total.energyKcal, true)} kcal`
                      : day > today
                        ? "当天没有营养计划"
                        : "没有营养计划，也可以自主记录"}
                  </span>
                </div>
                <ChevronRight size={18} />
              </Link>
            )}
          </section>
        </Tabs.Content>
        <Tabs.Content value="plans">
          <StudentPlans day={day} />
        </Tabs.Content>
      </Tabs.Root>
      <Sheet
        open={!!preview}
        onOpenChange={(open) => {
          if (!open) setPreview(undefined);
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet max-h-[92dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>{preview?.title}</SheetTitle>
            <SheetDescription>
              {shortDay(day)} · {preview?.exercises.length} 个动作
            </SheetDescription>
          </SheetHeader>
          {preview && (
            <WorkoutPreview
              key={preview.id}
              workout={preview}
              day={day}
              actual={workouts.find((w) => w.workout.id === preview.id)?.actual}
              returnTo="calendar"
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
function StudentPlans({ day }: { day: string }) {
  const me = useLoaderData<Identity>();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") === "nutrition" ? "nutrition" : "training";
  const setKind = (next: "training" | "nutrition") =>
    setParams({ day, view: "plans", kind: next }, { replace: true });
  const query = useInfiniteQuery({
    queryKey: ["plan-versions", me.id, me.id, undefined],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/plan-versions", {
          signal,
          params: {
            path: { studentId: me.id },
            query: { cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(query.refetch);
  const data = !isAccessFailure(query.error)
    ? query.data?.pages.flatMap((p) => p.items)
    : undefined;
  const rows = data?.filter((p) => p.kind === kind);
  return (
    <section className="student-plan-list">
      <div className="student-plan-filters" aria-label="计划类别">
        <Button
          size="sm"
          variant={kind === "training" ? "secondary" : "ghost"}
          aria-pressed={kind === "training"}
          onClick={() => setKind("training")}
        >
          <Dumbbell size={17} />
          训练
        </Button>
        <Button
          size="sm"
          variant={kind === "nutrition" ? "secondary" : "ghost"}
          aria-pressed={kind === "nutrition"}
          onClick={() => setKind("nutrition")}
        >
          <Utensils size={17} />
          营养
        </Button>
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载计划
        </Button>
      )}
      {query.isPending && <Skeleton className="h-44 w-full rounded-2xl" />}
      {rows?.map((plan) => (
        <Link
          to={`/student/plan-versions/${plan.id}?day=${day}&kind=${kind}`}
          key={plan.id}
          className="student-plan-link"
        >
          <span className={`student-plan-icon ${plan.kind}`}>
            {plan.kind === "training" ? (
              <Dumbbell size={23} />
            ) : (
              <Utensils size={22} />
            )}
          </span>
          <div>
            <span className="student-status-pill">{planState(plan)}</span>
            <h2>{plan.name}</h2>
            <p>
              {plan.start.replaceAll("-", ".")} —{" "}
              {plan.end.replaceAll("-", ".")}
            </p>
            {plan.effectiveFrom &&
              plan.effectiveTo &&
              (plan.effectiveFrom !== plan.start ||
                plan.effectiveTo !== plan.end) && (
                <small>
                  有效安排 {shortDay(plan.effectiveFrom)} —{" "}
                  {shortDay(plan.effectiveTo)}
                </small>
              )}
          </div>
          <ChevronRight size={19} />
        </Link>
      ))}
      {rows && !rows.length && (
        <div className="student-calendar-empty">
          <CalendarDays size={31} />
          <h2>
            {query.hasNextPage ? "已加载的计划中没有" : "还没有"}
            {kind === "training" ? "训练" : "营养"}计划
          </h2>
          <p>
            {query.hasNextPage
              ? "可继续加载较早的计划"
              : "教练安排后会出现在这里"}
          </p>
        </div>
      )}
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="w-full"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "加载中…" : "加载更早的计划"}
        </Button>
      )}
      {data && data.length > 0 && (
        <p className="student-list-footnote">
          已加载 {data.length} 份计划{query.hasNextPage ? "" : " · 已全部显示"}
        </p>
      )}
    </section>
  );
}
