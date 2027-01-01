import { CoachPlanVersion } from "../coach/PlanVersion";
import { versionQuery } from "../private-queries";
import { NutritionDayDetails } from "./NutritionDetails";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams } from "react-router";
import { type Identity } from "../api";
import { Button } from "../ui";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { WorkoutDetails } from "./Calendar";
import { useState } from "react";
export function VersionPage() {
  const me = useLoaderData<Identity>();
  const { versionId = "" } = useParams();
  const [actionError, setActionError] = useState<unknown>();
  const query = useQuery({
    ...versionQuery(me.id, versionId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  if (me.role === "coach") {
    const error = actionError ?? query.error;
    const reload = async () => {
      setActionError(undefined);
      return query.refetch();
    };
    if (query.data && !isAccessFailure(error))
      return (
        <CoachPlanVersion
          key={versionId}
          version={query.data}
          reload={reload}
          denied={setActionError}
          error={error}
        />
      );
    return (
      <section className="version-browser-state">
        <h1>计划版本</h1>
        <ErrorNotice error={error} />
        {query.isPending && <p role="status">正在读取计划…</p>}
        {Boolean(error) && (
          <Button onClick={() => void reload()}>重新读取</Button>
        )}
      </section>
    );
  }
  return (
    <section className="card home">
      <h1>已交付计划版本</h1>
      <ErrorNotice error={actionError ?? query.error} />
      {(actionError || query.error) && (
        <Button
          onClick={() => {
            setActionError(undefined);
            void query.refetch();
          }}
        >
          重试读取计划
        </Button>
      )}
      {!isAccessFailure(actionError ?? query.error) && query.data && (
        <>
          <h2>{query.data.name}</h2>
          <p>
            {query.data.start}—{query.data.end} · 交付于{" "}
            {new Date(query.data.publishedAt).toLocaleString()}
          </p>
          <p>
            这是交付时的完整版本。当前生效安排见日历，历史版本不会随档案或公共库修改而重算。
          </p>
          <p>
            <Link to="/student/calendar">返回日历与计划</Link>
          </p>
          <p>
            {query.data.effectiveFrom && query.data.effectiveTo
              ? `当前生效范围：${query.data.effectiveFrom}—${query.data.effectiveTo}`
              : "当前没有生效安排。"}
          </p>
          <h2>交付时档案摘要</h2>
          <p>
            昵称：{query.data.profileSnapshot.basic.displayName ?? "暂无"} ·
            体重：{query.data.profileSnapshot.basic.weightKg ?? "暂无"} kg ·
            目标：{query.data.profileSnapshot.goal.primaryGoal ?? "暂无"}
          </p>
          {query.data.kind === "training"
            ? query.data.workouts.map((workout) => (
                <section key={workout.id}>
                  <h2>
                    {workout.day} · 第 {workout.ordinal} 次训练
                  </h2>
                  <WorkoutDetails workout={workout} />
                </section>
              ))
            : query.data.days.map((day) => (
                <section key={day.id}>
                  <h2>{day.day}</h2>
                  <NutritionDayDetails day={day} />
                </section>
              ))}
        </>
      )}
    </section>
  );
}
