import { Week } from "../Pulse";
import { NutritionDayDetails } from "./NutritionDetails";
import { formatted } from "./nutrition-types";
import { CalendarEntry } from "../workouts/CalendarEntry";
import { statuses } from "../workouts/status";
import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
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
  hideTitle,
}: {
  hideTitle?: boolean;
  workout: components["schemas"]["WorkoutView"];
}) {
  return (
    <article className="routine">
      {!hideTitle && <h3>{workout.title}</h3>}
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
        <Link to="/student">返回首页</Link> ·{" "}
        <a href="#versions">查看计划版本</a>
      </p>
      <Calendar studentId={me.id} />
      <VersionList studentId={me.id} />
    </section>
  );
}
export function useCalendar(
  studentId: string,
  relationshipId: string | undefined,
  from: string,
  to: string,
) {
  const me = useLoaderData<Identity>();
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
  return query;
}
function Calendar({
  studentId,
  relationshipId,
}: {
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const [from, setFrom] = useState(weekStart(businessToday()));
  const [choice, choose] = useState<string>();
  const to = addDays(from, 6);
  const selected =
    choice && choice >= from && choice <= to ? choice : undefined;
  const query = useCalendar(studentId, relationshipId, from, to);
  const singleDay =
    !!selected || new Set(query.data?.items.map((d) => d.day)).size === 1;
  return (
    <section id="schedule" aria-label="一周安排" className="calendar">
      <h2>一周安排</h2>
      <p>日期按北京时间。选择日期单看当天，再点一次查看整周。</p>
      <div className="calendar-tools">
        <Input
          id="calendar-from"
          label="查看周起始日期"
          type="date"
          value={from}
          onChange={(e) => {
            if (e.target.value) {
              choose(undefined);
              setFrom(e.target.value);
            }
          }}
        />
        <div className="actions">
          <Button
            className="secondary"
            onClick={() => setFrom(addDays(from, -7))}
          >
            上一周
          </Button>
          <Button
            onClick={() => {
              setFrom(weekStart(businessToday()));
              choose(businessToday());
            }}
          >
            回到本周
          </Button>
          <Button
            className="secondary"
            onClick={() => setFrom(addDays(from, 7))}
          >
            下一周
          </Button>
        </div>
      </div>
      <Week
        from={from}
        selected={selected}
        onDay={(day) => choose(day === selected ? undefined : day)}
        data={!query.error ? query.data : undefined}
      />
      {selected && (
        <div className="line">
          <b>{selected}</b>
          <Button className="quiet" onClick={() => choose(undefined)}>
            显示整周
          </Button>
        </div>
      )}
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button onClick={() => void query.refetch()}>重试载入日历</Button>
      )}
      {query.isPending && <p role="status">正在载入安排…</p>}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {!selected && query.data.items.length === 0 && (
            <p>这一周暂无训练或营养安排。</p>
          )}
          {selected && !query.data.items.some((d) => d.day === selected) && (
            <p>当天暂无计划安排。</p>
          )}
          <div className="agenda">
            {query.data.items
              .filter((d) => !selected || selected === d.day)
              .map((day) => (
                <article
                  className={day.kind}
                  key={`${day.day}:${day.versionId}`}
                >
                  <header>
                    <h2>{day.day}</h2>
                    <b>{day.kind === "training" ? "训练" : "饮食"}</b>
                  </header>

                  {day.kind === "training" ? (
                    day.workouts.map((workout) => (
                      <section key={workout.id}>
                        <details open={singleDay}>
                          <summary>
                            <b>{workout.title}</b> · {workout.exercises.length}{" "}
                            动作 ·{" "}
                            {workout.exercises.reduce(
                              (n, ex) => n + ex.sets.length,
                              0,
                            )}{" "}
                            组
                          </summary>
                          <WorkoutDetails workout={workout} hideTitle />
                        </details>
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
                      <details open={singleDay}>
                        <summary>
                          <b>{day.nutrition.meals.length} 餐</b> · 目标{" "}
                          {formatted(day.nutrition.targets.energyKcal, true)}{" "}
                          kcal
                        </summary>
                        <NutritionDayDetails day={day.nutrition} />
                      </details>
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
                  <Link
                    className="snapshot-link"
                    to={`/${me.role}/plan-versions/${day.versionId}`}
                  >
                    查看完整计划与交付时档案
                  </Link>
                </article>
              ))}
          </div>
          {(query.data.actualWorkouts ?? []).some(
            (r) => !selected || r.day === selected,
          ) && (
            <section aria-label="按实际日期查看的训练记录">
              <h2>训练记录（按实际日期）</h2>
              <ul>
                {(query.data.actualWorkouts ?? [])
                  .filter((r) => !selected || r.day === selected)
                  .map((record) => (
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
          {(query.data.actualNutrition ?? []).some(
            (r) => !selected || r.day === selected,
          ) && (
            <section aria-label="按实际日期查看的饮食记录">
              <h2>饮食记录（按实际日期）</h2>
              <ul>
                {(query.data.actualNutrition ?? [])
                  .filter((r) => !selected || r.day === selected)
                  .map((record) => (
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
export function useVersions(studentId: string, relationshipId?: string) {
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
  return query;
}
function VersionList({ studentId }: { studentId: string }) {
  const query = useVersions(studentId);
  return (
    <section>
      <h2 id="versions">我的计划版本</h2>
      <ErrorNotice error={query.error} />
      {!isAccessFailure(query.error) &&
        query.data?.pages
          .flatMap((p) => p.items)
          .map((v) => (
            <p key={v.id}>
              <Link to={`/student/plan-versions/${v.id}`}>
                {v.name} · {v.start}—{v.end}
              </Link>
            </p>
          ))}
      {query.hasNextPage && (
        <Button
          className="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          更多计划版本
        </Button>
      )}
    </section>
  );
}
