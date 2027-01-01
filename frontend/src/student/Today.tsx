import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Plus,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Progress } from "../../preview/ui/progress";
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
  useRequestKey,
} from "../requests";
import { businessToday, addDays } from "../plans/types";
import { nutritionDayQuery } from "../meals/queries";
import { useMyProfile } from "../profiles/useMyProfile";
import { ExercisePicture } from "./ExercisePicture";
import { studentDayQuery } from "./queries";
import { statuses } from "../workouts/status";
type Workout = components["schemas"]["WorkoutView"];
type Actual = components["schemas"]["CalendarWorkoutActual"];
const num = (value: number | null | undefined) =>
  value == null ? "—" : Math.round(value).toLocaleString("zh-CN");
export function StudentToday() {
  const me = useLoaderData<Identity>();
  const [params, setParams] = useSearchParams();
  const today = businessToday();
  const requested = params.get("day");
  const day =
    requested &&
    /^\d{4}-\d{2}-\d{2}$/.test(requested) &&
    !Number.isNaN(Date.parse(requested)) &&
    new Date(requested).toISOString().slice(0, 10) === requested
      ? requested
      : today;
  const profile = useMyProfile(me);
  const calendar = useQuery(studentDayQuery(me.id, day));
  const nutrition = useQuery(nutritionDayQuery(me.id, me.id, day));
  useRefreshOnFocus(calendar.refetch);
  useRefreshOnFocus(nutrition.refetch);
  const [preview, setPreview] = useState<Workout>();
  const available = !isAccessFailure(calendar.error)
    ? calendar.data
    : undefined;
  const workouts =
    available?.items.flatMap((item) =>
      item.kind === "training"
        ? item.workouts.map((workout) => ({
            workout,
            actual: item.actual?.find((a) => a.slotId === workout.id),
          }))
        : [],
    ) ?? [];
  const extra =
    available?.actualWorkouts?.filter(
      (a) => !workouts.some((w) => w.actual?.id === a.id),
    ) ?? [];
  const intake = !isAccessFailure(nutrition.error) ? nutrition.data : undefined;
  const future = day > today;
  const choose = (next: string) => {
    setPreview(undefined);
    setParams(next === today ? {} : { day: next });
  };
  return (
    <div className="student-today">
      <section className="student-greeting">
        <h1>
          {day === today
            ? profile.data?.basic.displayName
              ? `你好，${profile.data.basic.displayName}`
              : "今天的安排"
            : `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`}
        </h1>
      </section>
      <section className="student-date-picker" aria-label="选择日期">
        <div className="student-section-line">
          <strong>
            {Number(day.slice(5, 7))}月{Number(day.slice(8))}日{" "}
            <span>
              {new Intl.DateTimeFormat("zh-CN", {
                weekday: "long",
                timeZone: "Asia/Shanghai",
              }).format(new Date(day + "T12:00:00+08:00"))}
            </span>
          </strong>
          <div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="前一天"
              onClick={() => choose(addDays(day, -1))}
            >
              <ChevronLeft size={18} />
            </Button>
            <button type="button" onClick={() => choose(today)}>
              今天
            </button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="后一天"
              onClick={() => choose(addDays(day, 1))}
            >
              <ChevronRight size={18} />
            </Button>
          </div>
        </div>
        <div className="student-date-strip">
          {Array.from({ length: 7 }, (_, i) => addDays(day, i - 3)).map(
            (date) => (
              <button
                type="button"
                key={date}
                onClick={() => choose(date)}
                aria-pressed={date === day}
                className={date === day ? "selected" : ""}
              >
                <span>
                  {new Intl.DateTimeFormat("zh-CN", {
                    weekday: "short",
                    timeZone: "Asia/Shanghai",
                  })
                    .format(new Date(date + "T12:00:00+08:00"))
                    .replace("周", "")}
                </span>
                <strong>{date.slice(8)}</strong>
                <i className={date === today ? "is-today" : ""} />
              </button>
            ),
          )}
        </div>
      </section>
      <section aria-label="训练安排">
        <div className="student-section-line">
          <h2>
            <Dumbbell size={19} /> {day === today ? "今日训练" : "训练安排"}
          </h2>
          <Link to={`/student/calendar?day=${day}`}>
            日历 <ChevronRight size={16} />
          </Link>
        </div>
        <ErrorNotice error={calendar.error} />
        {calendar.error && (
          <Button variant="outline" onClick={() => void calendar.refetch()}>
            重新加载训练
          </Button>
        )}
        {calendar.isPending && <Skeleton className="h-44 w-full rounded-2xl" />}
        {workouts.map(({ workout, actual }) => (
          <article className="student-workout-card" key={workout.id}>
            <div className="student-workout-art">
              {workout.exercises.slice(0, 3).map((e) => (
                <ExercisePicture key={e.exerciseOrder} name={e.name} />
              ))}
            </div>
            <div className="student-workout-copy">
              <span className="student-eyebrow">
                {actual ? statuses[actual.status] : "教练安排"}
              </span>
              <h3>{workout.title}</h3>
              <p>
                {workout.exercises.length} 个动作 ·{" "}
                {workout.exercises.reduce((n, e) => n + e.sets.length, 0)} 组
                {actual ? ` · 已记录 ${actual.savedSets} 组` : ""}
              </p>
              <Button
                onClick={() => setPreview(workout)}
                className="student-primary"
              >
                {actual?.status === "in_progress"
                  ? "继续训练"
                  : actual
                    ? "查看训练"
                    : future
                      ? "查看动作"
                      : "准备训练"}
                <ArrowRight size={17} />
              </Button>
            </div>
          </article>
        ))}
        {available && !workouts.length && (
          <div className="student-rest-card">
            <Dumbbell size={25} />
            <div>
              <h3>{day === today ? "今天没有计划训练" : "当天没有计划训练"}</h3>
              <p>
                {extra.length
                  ? "你的自主训练记录在下方"
                  : "按自己的节奏，休息或自主练习"}
              </p>
            </div>
            {!future && (
              <Button variant="outline" size="icon" asChild>
                <Link to="/student/workouts/new" aria-label="自主记录训练">
                  <Plus size={20} />
                </Link>
              </Button>
            )}
          </div>
        )}
        {extra.map((record) => (
          <Link
            className="student-record-link"
            key={record.id}
            to={`/student/workouts/${record.id}`}
          >
            <Dumbbell size={19} />
            <div>
              <strong>{record.title}</strong>
              <span>
                {statuses[record.status]} · {record.savedSets} 组
              </span>
            </div>
            <ChevronRight size={18} />
          </Link>
        ))}
      </section>
      <section aria-label="饮食与营养">
        <div className="student-section-line">
          <h2>
            <Utensils size={18} /> 饮食与营养
          </h2>
          <Link to={`/student/nutrition?day=${day}`}>
            饮食日志 <ChevronRight size={16} />
          </Link>
        </div>
        <ErrorNotice error={nutrition.error} />
        {nutrition.error && (
          <Button variant="outline" onClick={() => void nutrition.refetch()}>
            重新加载饮食
          </Button>
        )}
        {nutrition.isPending && (
          <Skeleton className="h-56 w-full rounded-2xl" />
        )}
        {intake && (
          <div className="student-nutrition-card">
            <div className="student-energy">
              <div className="student-energy-icon">
                <Flame size={27} />
              </div>
              <div>
                <span>已记录能量</span>
                <p>
                  <strong>{num(intake.actual?.energyKcal)}</strong>
                  <small> / {num(intake.targets?.energyKcal)} kcal</small>
                </p>
              </div>
              <Link
                aria-label={future ? "查看餐次" : "记录一餐"}
                to={`/student/nutrition?day=${day}`}
                className="student-add-meal"
              >
                <Plus size={21} />
              </Link>
            </div>
            <NutrientBar
              label="能量"
              value={intake.actual?.energyKcal}
              target={intake.targets?.energyKcal}
              unit="kcal"
            />
            <div className="student-macros">
              {(
                [
                  ["proteinG", "蛋白质"],
                  ["carbohydrateG", "碳水"],
                  ["fatG", "脂肪"],
                ] as const
              ).map(([key, label]) => (
                <NutrientBar
                  key={key}
                  label={label}
                  value={intake.actual?.[key]}
                  target={intake.targets?.[key]}
                  unit="g"
                />
              ))}
            </div>
            <div className="student-meal-shortcuts">
              {intake.plannedMeals.map(({ slot, record }) => (
                <Link
                  to={`/student/nutrition?day=${day}#meal-${record?.id ?? slot.id}`}
                  key={slot.id}
                >
                  <span className={record ? "recorded" : ""}>
                    {record ? <Check size={16} /> : <Utensils size={16} />}
                  </span>
                  <strong>{slot.name}</strong>
                  <small>
                    {record
                      ? record.status === "not_eaten"
                        ? "未进食"
                        : `${num(record.actual.energyKcal)} kcal`
                      : "未记录"}
                  </small>
                  <ChevronRight size={15} />
                </Link>
              ))}
            </div>
            {!intake.plannedMeals.length && (
              <Link
                className="student-record-link"
                to={`/student/nutrition?day=${day}`}
              >
                <Utensils size={19} />
                <span>{future ? "查看当天饮食" : "记录实际吃过的食物"}</span>
                <ChevronRight size={17} />
              </Link>
            )}
            <p className="student-nutrition-note">
              {intake.confirmed
                ? "当天饮食已确认齐全"
                : intake.missingMealIds.length
                  ? `${intake.missingMealIds.length} 餐还未记录`
                  : intake.actual
                    ? "记录后可在饮食日志确认当天餐次"
                    : "记录一餐后，这里会显示摄入进度"}
            </p>
          </div>
        )}
      </section>
      <div className="student-quick-links">
        <Link to="/student/workouts">
          <Dumbbell size={19} />
          训练记录
          <ChevronRight size={16} />
        </Link>
        <Link to="/student/body">
          <ChartIcon />
          体测与目标
          <ChevronRight size={16} />
        </Link>
      </div>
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
              {day} · {preview?.exercises.length} 个动作
            </SheetDescription>
          </SheetHeader>
          {preview && (
            <WorkoutPreview
              key={preview.id}
              workout={preview}
              day={day}
              actual={workouts.find((w) => w.workout.id === preview.id)?.actual}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
function ChartIcon() {
  return <Flame size={19} />;
}
function NutrientBar({
  label,
  value,
  target,
  unit,
}: {
  label: string;
  value?: number | null;
  target?: number | null;
  unit: string;
}) {
  return (
    <div className="student-nutrient">
      <div>
        <span>{label}</span>
        <small>
          {num(value)}
          {target != null ? ` / ${num(target)}` : ""} {unit}
        </small>
      </div>
      <Progress
        aria-label={`${label}已记录${num(value)}，目标${num(target)}${unit}`}
        value={
          value != null && target && target > 0
            ? Math.min(100, (value / target) * 100)
            : 0
        }
      />
    </div>
  );
}
function WorkoutPreview({
  workout,
  day,
  actual,
}: {
  workout: Workout;
  day: string;
  actual?: Actual;
}) {
  const navigate = useNavigate(),
    cache = useQueryClient(),
    me = useLoaderData<Identity>();
  const key = useRequestKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const start = async () => {
    if (busy) return;
    if (actual) {
      navigate(`/student/workouts/${actual.id}`);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const body = { slotId: workout.id, performedOn: day };
      const record = checked(
        await api.POST("/api/v1/workouts", {
          params: {
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": key.keyFor(body),
            },
          },
          body,
        }),
      );
      void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
      void cache.invalidateQueries({ queryKey: ["workouts", me.id] });
      navigate(`/student/workouts/${record.id}`);
    } catch (e) {
      setError(e);
      if (e instanceof Error)
        void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="student-preview-body">
        {workout.exercises.map((exercise) => (
          <div
            className="student-preview-exercise"
            key={exercise.exerciseOrder}
          >
            <ExercisePicture name={exercise.name} />
            <div>
              <strong>{exercise.name}</strong>
              <p>
                {exercise.sets.length} 组 ·{" "}
                {exercise.sets[0]?.reps != null
                  ? `每组 ${exercise.sets[0].reps} 次`
                  : exercise.sets[0]?.seconds != null
                    ? `每组 ${exercise.sets[0].seconds} 秒`
                    : "按计划练习"}
              </p>
              {exercise.instructions && <p>{exercise.instructions}</p>}
            </div>
          </div>
        ))}
        <ErrorNotice error={error} />
      </div>
      <div className="student-sheet-action">
        <Button
          className="student-primary w-full"
          disabled={busy || (!actual && day > businessToday())}
          onClick={() => void start()}
        >
          {busy
            ? "正在开始…"
            : actual
              ? actual.status === "in_progress"
                ? "继续训练"
                : "查看实际记录"
              : day > businessToday()
                ? "到训练当天再开始"
                : "开始训练"}
          <ArrowRight size={18} />
        </Button>
      </div>
    </>
  );
}
