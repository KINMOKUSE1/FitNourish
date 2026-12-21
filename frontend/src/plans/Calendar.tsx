import { NutritionDayDetails } from "./NutritionDetails";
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
  studentId,
  relationshipId,
}: {
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const [from, setFrom] = useState(weekStart(businessToday()));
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
  return (
    <section aria-label="一周安排">
      <h2>一周安排</h2>
      <p>日期按北京时间。计划内容与实际记录分开显示。</p>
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
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button onClick={() => void query.refetch()}>重试载入日历</Button>
      )}
      {query.isPending && <p role="status">正在载入安排…</p>}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {query.data.items.length === 0 && <p>这一周暂无训练或营养安排。</p>}
          {query.data.items.map((day) => (
            <article key={`${day.day}:${day.versionId}`}>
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
                    <p>尚无实际训练记录</p>
                  </section>
                ))
              ) : (
                <>
                  <NutritionDayDetails day={day.nutrition} />
                  <p>尚无实际饮食记录</p>
                </>
              )}
            </article>
          ))}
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
    <section>
      <h2>我的计划版本</h2>
      <ErrorNotice error={query.error} />
      {!isAccessFailure(query.error) &&
        query.data?.pages
          .flatMap((p) => p.items)
          .map((v) => (
            <p key={v.id}>
              <Link to={`/${me.role}/plan-versions/${v.id}`}>
                {v.name} · {v.start}—{v.end}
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
