import { PlanWeek } from "../coach/PlanWeek";
import { NutritionDayDetails } from "./NutritionDetails";
import { formatted } from "./nutrition-types";
import { CalendarEntry } from "../workouts/CalendarEntry";
import { statuses } from "../workouts/status";
import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { api, type Identity } from "../api";
import { Button, Input } from "../ui";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { addDays, businessToday, weekStart } from "./types";
import type { components } from "../api.generated";
export function WorkoutDetails({
  workout,
}: {
  workout: components["schemas"]["WorkoutView"];
}) {
  return (
    <article>
      <h3>{workout.title}</h3>
      {workout.exercises.map((exercise) => (
        <section key={exercise.exerciseOrder}>
          <h4>{exercise.name}</h4>
          <p>{exercise.instructions}</p>
          <ul>
            {exercise.sets.map((set) => (
              <li key={set.id}>
                第 {set.setNo} 组：{set.kg != null ? `${set.kg} kg × ` : ""}
                {set.reps != null ? `${set.reps} 次` : `${set.seconds} 秒`}
                ，休息 {set.restSeconds} 秒
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
export function StudentCalendarPage() {
  const me = useLoaderData<Identity>();
  return (
    <section className="card home">
      <h1>日历与我的计划</h1>
      <p>
        <Link to="/student">返回首页</Link>
      </p>
      <Calendar studentId={me.id} />
      <VersionList studentId={me.id} />
    </section>
  );
}
export function Calendar({
  onCreate,
  studentId,
  relationshipId,
}: {
  onCreate?:()=>void;
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const [search] = useSearchParams();
  const [from, setFrom] = useState(() => {
    const requested = me.role === "student" ? search.get("day") : null;
    return weekStart(requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && !Number.isNaN(Date.parse(requested)) && new Date(requested).toISOString().slice(0, 10) === requested ? requested : businessToday());
  });
  const to = addDays(from, 6);
  const query = useQuery({
    queryKey: ["calendar", me.id, studentId, relationshipId, from, to],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          params: { path: { studentId }, query: { from, to, relationshipId } },
        }),
      ),
  });
  useRefreshOnFocus(query.refetch);
  if (me.role === "coach")
    return (
      <section aria-label="一周安排" className="coach-week">
        <ErrorNotice error={query.error} />
        {query.error && (
          <Button onClick={() => void query.refetch()}>重试载入日历</Button>
        )}
        {query.isPending && <p role="status">正在载入安排…</p>}
        <PlanWeek onCreate={onCreate}
          key={from}
          data={isAccessFailure(query.error) ? undefined : query.data}
          from={from}
          setFrom={setFrom}
          studentId={studentId}
          relationshipId={relationshipId}
        />
      </section>
    );
  return (
    <section aria-label="一周安排">
      <h2>一周安排</h2>
      <p>日期按北京时间。计划内容与实际记录分开显示。</p>
      <div className="form-line">
        <Input
          id="calendar-from"
          label="查看周起始日期"
          type="date"
          value={from}
          onChange={(e) => {
            if (e.target.value) setFrom(e.target.value);
          }}
        />
        <div className="actions">
          <Button onClick={() => setFrom(addDays(from, -7))}>上一周</Button>
          <Button onClick={() => setFrom(weekStart(businessToday()))}>
            回到本周
          </Button>
          <Button onClick={() => setFrom(addDays(from, 7))}>下一周</Button>
        </div>
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button onClick={() => void query.refetch()}>重试载入日历</Button>
      )}
      {query.isPending && <p role="status">正在载入安排…</p>}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {query.data.items.length === 0 && <p>这一周暂无训练或营养安排。</p>}
          <div className="week-list">
            {[...query.data.items]
              .sort(
                (a, b) =>
                  a.day.localeCompare(b.day) || b.kind.localeCompare(a.kind),
              )
              .map((day, i, days) => (
                <article
                  id={
                    days[i - 1]?.day !== day.day ? "date-" + day.day : undefined
                  }
                  className="scroll-mt-6"
                  key={`${day.day}:${day.versionId}`}
                >
                  <h2>{day.day}</h2>
                  <p>
                    <Link to={`/${me.role}/plan-versions/${day.versionId}`}>
                      查看完整计划与交付时档案
                    </Link>
                  </p>
                  {day.kind === "training" ? (
                    day.workouts.map((workout) => (
                      <section key={workout.id}>
                        <WorkoutDetails workout={workout} />
                        <CalendarEntry
                          slotId={workout.id}
                          day={day.day}
                          actual={day.actual?.find(
                            (item) => item.slotId === workout.id,
                          )}
                        />
                      </section>
                    ))
                  ) : (
                    <>
                      <NutritionDayDetails day={day.nutrition} />
                      {day.actual ? (
                        <p>
                          已记录摄入：
                          {formatted(day.actual.total.energyKcal, true)} kcal ·
                          已处理 {day.actual.recordedMeals} 餐 ·{" "}
                          {day.actual.missingMeals} 餐缺失 ·{" "}
                          {day.actual.confirmed ? "当日已确认" : "当日尚未确认"}
                        </p>
                      ) : (
                        <p>尚无实际饮食记录</p>
                      )}
                      <Link
                        to={
                          me.role === "student"
                            ? `/student/nutrition?day=${day.day}`
                            : `/coach/students/${studentId}/nutrition?day=${day.day}${relationshipId ? `&relationshipId=${relationshipId}` : ""}`
                        }
                      >
                        {me.role === "student"
                          ? "登记或查看实际饮食"
                          : "查看当日实际饮食"}
                      </Link>
                    </>
                  )}
                </article>
              ))}
          </div>
          {(query.data.actualWorkouts ?? []).length > 0 && (
            <section aria-label="按实际日期查看的训练记录">
              <h2>训练记录（按实际日期）</h2>
              <ul>
                {(query.data.actualWorkouts ?? []).map((record) => (
                  <li key={record.id}>
                    <Link to={`/${me.role}/workouts/${record.id}`}>
                      {record.day} · {record.title}
                    </Link>{" "}
                    · {statuses[record.status]} · {record.savedSets} 组 ·
                    实际容量 {record.volumeKg} kg
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(query.data.actualNutrition ?? []).length > 0 && (
            <section aria-label="按实际日期查看的饮食记录">
              <h2>饮食记录（按实际日期）</h2>
              <ul>
                {(query.data.actualNutrition ?? []).map((record) => (
                  <li key={record.day}>
                    <Link
                      to={
                        me.role === "student"
                          ? `/student/nutrition?day=${record.day}`
                          : `/coach/students/${studentId}/nutrition?day=${record.day}${relationshipId ? `&relationshipId=${relationshipId}` : ""}`
                      }
                    >
                      {record.day} · 已记录摄入{" "}
                      {formatted(record.total.energyKcal, true)} kcal
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  );
}
export function VersionList({
  studentId,
  relationshipId,
}: {
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const query = useInfiniteQuery({
    queryKey: ["plan-versions", me.id, studentId, relationshipId],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/plan-versions", {
          params: {
            path: { studentId },
            query: { relationshipId, cursor: pageParam ?? undefined },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(query.refetch);
  return (
    <section className={me.role === "coach" ? "panel" : undefined}>
      <h2>{me.role === "coach" ? "计划版本" : "我的计划版本"}</h2>
      {me.role === "coach" &&
        query.data?.pages.every((p) => !p.items.length) && (
          <p>暂无已交付版本。</p>
        )}
      <ErrorNotice error={query.error} />
      {!isAccessFailure(query.error) &&
        query.data?.pages
          .flatMap((p) => p.items)
          .map((v) => (
            <p key={v.id} className="version-row">
              {me.role === "coach" && (
                <span className="rounded-md bg-muted px-2 py-1 text-xs">
                  {v.kind === "training" ? "训练" : "营养"} ·{" "}
                  {!v.effectiveFrom || !v.effectiveTo
                    ? "已撤回"
                    : v.effectiveTo < businessToday()
                      ? "历史"
                      : v.effectiveFrom > businessToday()
                        ? "待生效"
                        : "生效中"}
                </span>
              )}
              <Link to={`/${me.role}/plan-versions/${v.id}`}>
                {v.name}<span className="plan-version-dates">{v.start} — {v.end}</span>
              </Link>
            </p>
          ))}
      {query.hasNextPage && (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          更多计划版本
        </Button>
      )}
    </section>
  );
}
