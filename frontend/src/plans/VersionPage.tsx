import { versionQuery } from "../private-queries";
import { NutritionDayDetails } from "./NutritionDetails";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams } from "react-router";
import { type Identity } from "../api";
import { Button } from "../ui";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { WorkoutDetails } from "./Calendar";
import { VersionActions } from "./VersionActions";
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
  return (
    <section className="card home version">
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
            <Link
              to={
                me.role === "student"
                  ? "/student/calendar"
                  : `/coach/students/${query.data.studentId}/plans?relationshipId=${query.data.relationshipId}`
              }
            >
              返回日历与计划
            </Link>
          </p>
          <p>
            {query.data.effectiveFrom && query.data.effectiveTo
              ? `当前生效范围：${query.data.effectiveFrom}—${query.data.effectiveTo}`
              : "当前没有生效安排。"}
          </p>
          <nav className="local-index" aria-label="版本日期目录">
            {(query.data.kind === "training"
              ? query.data.workouts
              : query.data.days
            ).map((item) => (
              <a key={item.id} href={"#plan-" + item.id}>
                {item.day.slice(5).replace("-", "/")}
                {"ordinal" in item ? " · 第 " + item.ordinal + " 次" : ""}
              </a>
            ))}
            {me.role === "coach" && <a href="#revision">调整计划</a>}
          </nav>
          {me.role === "coach" && (
            <div id="revision">
              <VersionActions
                key={query.data.id}
                version={query.data}
                reload={query.refetch}
                denied={setActionError}
              />
            </div>
          )}
          <h2>交付时档案摘要</h2>
          <p>
            昵称：{query.data.profileSnapshot.basic.displayName ?? "暂无"} ·
            体重：{query.data.profileSnapshot.basic.weightKg ?? "暂无"} kg ·
            目标：{query.data.profileSnapshot.goal.primaryGoal ?? "暂无"}
          </p>
          <div className="published">
            {query.data.kind === "training"
              ? query.data.workouts.map((workout) => (
                  <section id={"plan-" + workout.id} key={workout.id}>
                    <h2>
                      {workout.day} · 第 {workout.ordinal} 次训练
                    </h2>
                    <WorkoutDetails workout={workout} />
                  </section>
                ))
              : query.data.days.map((day) => (
                  <section id={"plan-" + day.id} key={day.id}>
                    <h2>{day.day}</h2>
                    <NutritionDayDetails day={day} />
                  </section>
                ))}
          </div>
        </>
      )}
    </section>
  );
}
