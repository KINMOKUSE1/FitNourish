import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { workoutsQuery } from "./queries";
import { statuses } from "./status";
export function WorkoutHistory() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params, setParams] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const exerciseId = params.get("exerciseId") ?? undefined;
  const query = useInfiniteQuery({
    ...workoutsQuery(me.id, studentId, relationshipId, exerciseId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const records = query.data?.pages.flatMap((page) => page.items) ?? [];
  const choices = new Map<string, string>();
  for (const record of records)
    for (const exercise of record.exercises)
      if (!choices.has(exercise.exerciseId))
        choices.set(exercise.exerciseId, exercise.name);
  const comparison = exerciseId
    ? records.flatMap((r) => {
        const sets = r.exercises
          .filter((ex) => ex.exerciseId === exerciseId)
          .flatMap((ex) => ex.sets);
        if (!sets.length) return [];
        return [
          {
            id: r.id,
            day: r.performedOn,
            sets: sets.length,
            kg: sets.reduce((sum, x) => sum + (x.reps ?? 0) * (x.kg ?? 0), 0),
            seconds: sets.reduce((sum, x) => sum + (x.seconds ?? 0), 0),
            reps: sets.reduce((sum, x) => sum + (x.reps ?? 0), 0),
          },
        ];
      })
    : [];
  return (
    <section className="card home history">
      <h1>实际训练历史</h1>
      <p>
        <Link
          to={
            me.role === "student"
              ? "/student"
              : `/coach/students/${studentId}/profile?relationshipId=${relationshipId ?? ""}`
          }
        >
          返回{me.role === "student" ? "首页" : "学员档案"}
        </Link>
      </p>
      {me.role === "student" && (
        <p>
          <Link className="primary" to="/student/workouts/new">
            开始自主训练
          </Link>
          {" · "}
          <Link to="/student/calendar">从日历开始或补录计划训练</Link>
        </p>
      )}
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button onClick={() => void query.refetch()}>重试训练历史</Button>
      )}
      {!isAccessFailure(query.error) && (
        <>
          <p>列表仅包含已经建立的实际记录，计划漏练在日历中单独标示。</p>
          <label htmlFor="history-exercise">筛选已记录的动作</label>
          <select
            id="history-exercise"
            value={exerciseId ?? ""}
            onChange={(event) => {
              const next = new URLSearchParams(params);
              if (event.target.value)
                next.set("exerciseId", event.target.value);
              else next.delete("exerciseId");
              setParams(next);
            }}
          >
            <option value="">所有动作</option>
            {exerciseId && !choices.has(exerciseId) && (
              <option value={exerciseId}>当前筛选动作</option>
            )}
            {Array.from(choices, ([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <p>筛选含此动作的训练；可先载入更早记录查找历史动作。</p>
          {records.length === 0 && <p>暂无实际训练记录。</p>}
          {comparison.length > 0 && (
            <section className="comparison">
              <h2>{choices.get(exerciseId!)} · 单动作实绩</h2>
              <p className="hint">
                仅统计该动作已保存的组。下方记录列出整场容量。
              </p>
              <table>
                <thead>
                  <tr>
                    <th>日期</th>
                    <th>组</th>
                    <th>次数</th>
                    <th>容量 / 时长</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((x) => (
                    <tr key={x.id}>
                      <td>
                        <Link to={`/${me.role}/workouts/${x.id}`}>{x.day}</Link>
                      </td>
                      <td>{x.sets}</td>
                      <td>{x.reps || "—"}</td>
                      <td>
                        {x.seconds
                          ? x.seconds + " 秒"
                          : x.kg
                            ? +x.kg.toFixed(2) + " kg"
                            : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <ul className="record-list">
            {records.map((record) => (
              <li key={record.id} className={record.status}>
                <span>
                  <Link to={`/${me.role}/workouts/${record.id}`}>
                    {record.performedOn} · {record.title}
                  </Link>
                  {record.isBackfill ? " · 补录" : ""}
                  <br />
                  {statuses[record.status]} · {record.summary.savedSets} 组 ·
                  容量 {record.summary.volumeKg} kg
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {query.hasNextPage && (
        <Button
          className="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          载入更早训练
        </Button>
      )}
    </section>
  );
}
