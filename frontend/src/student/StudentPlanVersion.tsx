import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { Accordion } from "radix-ui";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Dumbbell,
  Flame,
  Utensils,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import { versionQuery } from "../private-queries";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import type { Version } from "../plans/types";
import { foodStates } from "../plans/nutrition-types";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import {
  localDate,
  planState,
  requestedDay,
  shortDay,
  targetText,
  uniformTargets,
} from "./plan-display";
import { nutrientNumber } from "./NutritionSummary";
import { ExercisePicture } from "./ExercisePicture";
import { LibraryPicture } from "./LibraryPicture";
type Workout = components["schemas"]["WorkoutView"];
type Nutrition = components["schemas"]["NutritionDayView"];
export function StudentPlanVersion() {
  const me = useLoaderData<Identity>(),
    { versionId = "" } = useParams();
  const [params] = useSearchParams();
  const backDay = requestedDay(params.get("day"));
  const query = useQuery({
    ...versionQuery(me.id, versionId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const version = !isAccessFailure(query.error) ? query.data : undefined;
  return (
    <div className="student-plan-page">
      <div className="student-plan-back">
        <Button asChild variant="ghost" size="sm">
          <Link
            to={`/student/calendar?day=${backDay}${params.get("from") === "calendar" ? "" : `&view=plans&kind=${params.get("kind") === "nutrition" ? "nutrition" : "training"}`}`}
          >
            <ArrowLeft size={18} />
            {params.get("from") === "calendar" ? "日历安排" : "教练计划"}
          </Link>
        </Button>
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载计划
        </Button>
      )}
      {query.isPending && <Skeleton className="h-60 w-full rounded-2xl" />}
      {version && <PlanDetail key={version.id} version={version} />}
    </div>
  );
}
function PlanDetail({ version }: { version: Version }) {
  const [params, setParams] = useSearchParams();
  const dates = [
    ...new Set(
      version.kind === "training"
        ? version.workouts.map((w) => w.day)
        : version.days.map((d) => d.day),
    ),
  ].sort();
  const wanted = requestedDay(params.get("date") ?? params.get("day"));
  const day = dates.includes(wanted)
    ? wanted
    : (dates.find((d) => d >= wanted) ?? dates.at(-1) ?? version.start);
  const effective =
    !!version.effectiveFrom &&
    !!version.effectiveTo &&
    day >= version.effectiveFrom &&
    day <= version.effectiveTo;
  const [showProfile, setShowProfile] = useState(false);
  const dateStrip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = dateStrip.current;
    const chosen = strip?.querySelector<HTMLButtonElement>(
      'button[aria-pressed="true"]',
    );
    if (strip && chosen)
      strip.scrollLeft =
        chosen.offsetLeft - (strip.clientWidth - chosen.clientWidth) / 2;
  }, [day]);
  return (
    <>
      <header className="student-plan-hero">
        <div className="student-plan-hero-top">
          <span className={`student-plan-icon ${version.kind}`}>
            {version.kind === "training" ? (
              <Dumbbell size={25} />
            ) : (
              <Utensils size={24} />
            )}
          </span>
          <div>
            <p>
              {version.kind === "training" ? "训练计划" : "营养计划"} ·{" "}
              {version.kind === "training"
                ? `${version.workouts.length} 次训练`
                : `${version.days.length} 天安排`}
            </p>
            <h1>{version.name}</h1>
          </div>
          <span className="student-status-pill">{planState(version)}</span>
        </div>
        <div className="student-plan-period">
          <CalendarDays size={16} />
          {version.start.replaceAll("-", ".")} —{" "}
          {version.end.replaceAll("-", ".")}
        </div>
      </header>
      {version.effectiveFrom &&
        version.effectiveTo &&
        (version.effectiveFrom !== version.start ||
          version.effectiveTo !== version.end) && (
          <p className="student-plan-range">
            有效安排：{version.effectiveFrom} — {version.effectiveTo}
          </p>
        )}
      {!!dates.length && (
        <>
          <div className="student-section-line">
            <h2>{version.kind === "training" ? "按次查看" : "每日餐单"}</h2>
            <span className="student-plan-count">{dates.length} 天</span>
          </div>
          <div
            ref={dateStrip}
            className="student-plan-dates"
            aria-label="选择计划日期"
          >
            {dates.map((date) => (
              <button
                type="button"
                key={date}
                aria-pressed={date === day}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.set("date", date);
                  setParams(next, { replace: true });
                }}
              >
                <span>
                  {new Intl.DateTimeFormat("zh-CN", {
                    weekday: "short",
                  }).format(localDate(date))}
                </span>
                <strong>{Number(date.slice(8))}</strong>
                <small>{Number(date.slice(5, 7))}月</small>
              </button>
            ))}
          </div>
          <div className="student-section-line">
            <h2>{shortDay(day)}</h2>
            <span className="student-plan-count">
              {effective ? "教练安排" : "原计划内容"}
            </span>
          </div>
          {version.kind === "training"
            ? version.workouts
                .filter((w) => w.day === day)
                .sort((a, b) => a.ordinal - b.ordinal)
                .map((w) => <TrainingPlan key={w.id} workout={w} />)
            : version.days
                .filter((d) => d.day === day)
                .map((d) => <NutritionPlan key={d.id} nutrition={d} />)}
          {effective && (
            <Button className="student-primary w-full" asChild>
              <Link
                to={
                  version.kind === "training"
                    ? `/student/calendar?day=${day}`
                    : `/student/nutrition?day=${day}&from=calendar`
                }
              >
                {version.kind === "training"
                  ? "查看当天安排与记录"
                  : "查看当天饮食日志"}
                <ArrowRight size={18} />
              </Link>
            </Button>
          )}
          {!effective && (
            <Button variant="outline" className="w-full" asChild>
              <Link to={`/student/calendar?day=${day}`}>
                查看当天日历与记录
                <ArrowRight size={18} />
              </Link>
            </Button>
          )}
        </>
      )}
      {!dates.length && (
        <div className="student-calendar-empty">
          <CalendarDays size={30} />
          <h2>这份计划没有安排内容</h2>
          <Button variant="outline" asChild>
            <Link
              to={`/student/calendar?day=${requestedDay(params.get("day"))}`}
            >
              查看日历
            </Link>
          </Button>
        </div>
      )}
      <section className="student-plan-about">
        <button
          type="button"
          aria-expanded={showProfile}
          onClick={() => setShowProfile(!showProfile)}
        >
          <span>计划信息</span>
          <ChevronDown size={17} className={showProfile ? "rotate-180" : ""} />
        </button>
        {showProfile && (
          <div>
            <p>
              交付于{" "}
              {new Intl.DateTimeFormat("zh-CN", {
                dateStyle: "medium",
                timeZone: "Asia/Shanghai",
              }).format(new Date(version.publishedAt))}
            </p>
            <p>
              当时目标：{version.profileSnapshot.goal.primaryGoal || "未填写"}
            </p>
            {version.profileSnapshot.basic.weightKg != null && (
              <p>当时体重：{version.profileSnapshot.basic.weightKg} kg</p>
            )}
          </div>
        )}
      </section>
    </>
  );
}
function TrainingPlan({ workout }: { workout: Workout }) {
  return (
    <section className="student-plan-session">
      <div className="student-section-line">
        <h3>{workout.title}</h3>
        <span className="student-plan-count">
          {workout.exercises.length} 动作 ·{" "}
          {workout.exercises.reduce((n, e) => n + e.sets.length, 0)} 组
        </span>
      </div>
      <Accordion.Root type="multiple" className="student-plan-exercises">
        {workout.exercises.map((e, index) => {
          const first = e.sets[0];
          const uniform = uniformTargets(e.sets);
          return (
            <Accordion.Item
              value={String(e.exerciseOrder)}
              key={e.exerciseOrder}
              className="student-plan-exercise"
            >
              <Accordion.Header>
                <Accordion.Trigger className="student-plan-exercise-trigger">
                  <ExercisePicture name={e.name} />
                  <span>
                    <small>动作 {String(index + 1).padStart(2, "0")}</small>
                    <strong>{e.name}</strong>
                    <span>
                      {e.sets.length} 组
                      {uniform ? ` · ${targetText(first)}` : " · 查看每组目标"}
                    </span>
                    {uniform && <small>组间休息 {first.restSeconds} 秒</small>}
                  </span>
                  <ChevronDown size={18} />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Content className="student-plan-exercise-body">
                <div className="student-plan-set-head">
                  <span>组</span>
                  <span>目标</span>
                  <span>休息</span>
                </div>
                {e.sets.map((s) => (
                  <div className="student-plan-set" key={s.id}>
                    <span>{s.setNo}</span>
                    <strong>{targetText(s)}</strong>
                    <span>{s.restSeconds} 秒</span>
                  </div>
                ))}
                {e.instructions && <p>{e.instructions}</p>}
              </Accordion.Content>
            </Accordion.Item>
          );
        })}
      </Accordion.Root>
    </section>
  );
}
function NutritionPlan({ nutrition }: { nutrition: Nutrition }) {
  return (
    <section className="student-plan-nutrition">
      <div className="student-plan-targets">
        <div className="student-agenda-energy">
          <Flame size={21} />
          <strong>{nutrientNumber(nutrition.targets.energyKcal, true)}</strong>
          <span>kcal 每日目标</span>
        </div>
        <div className="student-plan-macros">
          {(
            [
              ["proteinG", "蛋白质"],
              ["carbohydrateG", "碳水"],
              ["fatG", "脂肪"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <strong>
                {nutrientNumber(nutrition.targets[key])}
                <small> g</small>
              </strong>
            </div>
          ))}
        </div>
      </div>
      {nutrition.meals.map((meal) => (
        <article className="student-plan-meal" key={meal.id}>
          <div className="student-section-line">
            <h3>
              <Utensils size={17} />
              {meal.name}
            </h3>
            <span>
              {nutrientNumber(meal.planned.energyKcal, true)} kcal 餐单
            </span>
          </div>
          {meal.items.map((food) => (
            <div className="student-plan-food" key={food.id}>
              <LibraryPicture
                name={food.name}
                kind="food"
                className="student-calendar-food"
              />
              <div>
                <strong>{food.name}</strong>
                <span>
                  {nutrientNumber(food.grams)} g · {foodStates[food.state]}
                </span>
              </div>
              <span>
                {nutrientNumber(food.planned.energyKcal, true)}
                <small> kcal</small>
              </span>
            </div>
          ))}
        </article>
      ))}
    </section>
  );
}
