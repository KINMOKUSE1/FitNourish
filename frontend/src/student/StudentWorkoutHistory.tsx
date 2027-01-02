import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
  Dumbbell,
  Filter,
  Layers,
  Plus,
  Timer,
  Weight,
  X,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { workoutsQuery } from "../workouts/queries";
import { StudentExercisePicker } from "./StudentExercisePicker";
import { ExercisePicture } from "./ExercisePicture";
import { metricNumber as n } from "./body-display";
import { localDate, shortDay } from "./plan-display";
type RecordView = components["schemas"]["WorkoutRecordView"];
const labels = {
  in_progress: "进行中",
  completed: "已完成",
  partial: "部分完成",
  skipped: "已跳过",
};
export function StudentWorkoutHistory() {
  const cache = useQueryClient();
  const me = useLoaderData<Identity>(),
    [params, setParams] = useSearchParams(),
    [picker, setPicker] = useState(false);
  const exerciseId = params.get("exerciseId") || undefined;
  const query = useInfiniteQuery({
    ...workoutsQuery(me.id, me.id, undefined, exerciseId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const records = !isAccessFailure(query.error)
    ? (query.data?.pages.flatMap((p) => p.items) ?? [])
    : [];
  const unfiltered = cache.getQueryData(workoutsQuery(me.id, me.id).queryKey);
  const choices = new Map<string, { id: string; name: string }>();
  if (!isAccessFailure(query.error))
    for (const record of [
      ...(unfiltered?.pages.flatMap((page) => page.items) ?? []),
      ...records,
    ])
      for (const exercise of record.exercises)
        choices.set(exercise.exerciseId, {
          id: exercise.exerciseId,
          name: exercise.name,
        });
  const exerciseName = records
    .flatMap((r) => r.exercises)
    .find((e) => e.exerciseId === exerciseId)?.name;
  const groups = new Map<string, RecordView[]>();
  for (const record of records) {
    const month = record.performedOn.slice(0, 7);
    groups.set(month, [...(groups.get(month) ?? []), record]);
  }
  const filter = (id?: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set("exerciseId", id);
    else next.delete("exerciseId");
    setParams(next);
    setPicker(false);
  };
  return (
    <div className="student-history-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student" aria-label="返回今日">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>训练记录</h1>
        <Button
          variant="ghost"
          size="icon"
          aria-label="按动作查记录"
          onClick={() => setPicker(true)}
        >
          <Filter size={20} />
        </Button>
      </div>
      <Link to="/student/workouts/new" className="student-history-start">
        <span>
          <Plus size={23} />
        </span>
        <div>
          <strong>记录一次自主训练</strong>
          <p>选好动作，开始记录每一组</p>
        </div>
        <ChevronRight size={19} />
      </Link>
      <div className="student-history-tools">
        <span>
          {exerciseId ? exerciseName || "已选择动作" : "我的训练足迹"}
        </span>
        {exerciseId ? (
          <Button variant="ghost" size="sm" onClick={() => filter()}>
            清除筛选
            <X size={14} />
          </Button>
        ) : (
          <Button variant="ghost" size="sm" asChild>
            <Link to="/student/calendar">
              <CalendarDays size={15} />
              查看日历
            </Link>
          </Button>
        )}
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载记录
        </Button>
      )}
      {query.isPending && (
        <div className="student-history-skeleton">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      )}
      {Array.from(groups, ([month, items]) => (
        <section className="student-history-month" key={month}>
          <h2>
            {Number(month.slice(0, 4))}年{Number(month.slice(5))}月
          </h2>
          {items.map((record) => {
            const weighted = record.exercises.some((e) =>
              e.sets.some((s) => s.kg != null),
            );
            return (
              <Link
                key={record.id}
                to={`/student/workouts/${record.id}?from=history${exerciseId ? `&exerciseId=${encodeURIComponent(exerciseId)}` : ""}`}
                className={`student-history-card ${record.status}`}
              >
                <header>
                  <span>
                    {shortDay(record.performedOn)}
                    <small>
                      {localDate(record.performedOn).toLocaleDateString(
                        "zh-CN",
                        { weekday: "short" },
                      )}
                    </small>
                  </span>
                  <span>
                    {record.status === "completed" && <Check size={12} />}{" "}
                    {labels[record.status]}
                  </span>
                </header>
                <h3>
                  {record.title}
                  <ChevronRight size={18} />
                </h3>
                <div className="student-history-exercises">
                  {record.exercises.slice(0, 3).map((ex) => (
                    <ExercisePicture key={ex.exerciseOrder} name={ex.name} />
                  ))}
                  <span>
                    {record.exercises.length}个动作 ·{" "}
                    {record.slotId ? "教练安排" : "自主训练"}
                    {record.isBackfill ? " · 补录" : ""}
                  </span>
                </div>
                <div className="student-history-totals">
                  <span>
                    <Layers size={15} />
                    <strong>{record.summary.savedSets}</strong>
                    {record.summary.plannedSets != null
                      ? ` / ${record.summary.plannedSets}`
                      : ""}
                    组
                  </span>
                  {weighted && (
                    <span>
                      <Weight size={15} />
                      容量
                      <strong>{n(record.summary.volumeKg)}</strong>kg
                    </span>
                  )}
                  {record.summary.totalSeconds > 0 && (
                    <span>
                      <Timer size={15} />
                      计时
                      <strong>
                        {Math.floor(record.summary.totalSeconds / 60) > 0
                          ? `${Math.floor(record.summary.totalSeconds / 60)}分`
                          : ""}
                        {record.summary.totalSeconds % 60
                          ? `${record.summary.totalSeconds % 60}秒`
                          : ""}
                      </strong>
                    </span>
                  )}
                </div>
                <footer>
                  {record.status === "in_progress"
                    ? "继续这次训练"
                    : "查看记录"}
                  <ChevronRight size={15} />
                </footer>
              </Link>
            );
          })}
        </section>
      ))}
      {!query.isPending && !query.error && !records.length && (
        <section className="student-catalog-empty">
          <Dumbbell size={38} />
          <h2>
            {exerciseId
              ? "这个动作还没有训练记录"
              : "从第一组开始，留下你的进步"}
          </h2>
          <p>
            {exerciseId
              ? "换一个动作，或看看全部记录。"
              : "训练后，每一组的实绩都会留在这里。"}
          </p>
          <Button variant="outline" asChild>
            <Link to={exerciseId ? "/student/workouts" : "/student/calendar"}>
              {exerciseId ? "查看全部记录" : "查看训练安排"}
              <ChevronRight size={16} />
            </Link>
          </Button>
        </section>
      )}
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="student-catalog-more w-full"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "加载中…" : "加载更早的训练"}
        </Button>
      )}
      {picker && (
        <StudentExercisePicker
          mode="filter"
          selected={exerciseId}
          history={Array.from(choices.values())}
          close={() => setPicker(false)}
          select={(ex) => filter(ex?.id)}
        />
      )}
    </div>
  );
}
