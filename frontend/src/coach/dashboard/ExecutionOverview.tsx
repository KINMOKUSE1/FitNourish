import { useQueries } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowUpRight, Dumbbell, RotateCcw, Utensils } from "lucide-react";
import type { EChartsCoreOption } from "echarts/core";
import type { Student } from "../../../preview/roster";
import { Button } from "../../../preview/ui/button";
import { Card } from "../../../preview/ui/card";
import { Progress } from "../../../preview/ui/progress";
import { Skeleton } from "../../../preview/ui/skeleton";
import type { components } from "../../api.generated";
import { progressQuery } from "../../progress/queries";
import { ErrorNotice, isAccessFailure } from "../../requests";
import { ChartCanvas } from "../charts/ChartCanvas";
import { CompletionRing } from "../charts/CompletionRing";

type Data = components["schemas"]["ProgressView"];
type Kind = "training" | "nutrition";
type DailyPoint = {
  day: string;
  training: number | null;
  nutrition: number | null;
};
const rate = (complete: number, scheduled: number) =>
  scheduled > 0 ? Math.round((complete / scheduled) * 1000) / 10 : null;
const percent = (value: number | null) => (value == null ? "—" : value + "%");
const periodKey = (data: Data) =>
  [data.period.start, data.period.end, data.period.endedThrough].join("/");

function dailyPoints(data: Data[]): DailyPoint[] {
  const days = new Map<
    string,
    {
      training: { complete: number; scheduled: number };
      nutrition: { complete: number; scheduled: number };
    }
  >();
  for (const item of data) {
    for (const day of item.training.daily) {
      if (day.day > item.period.endedThrough) continue;
      if (!days.has(day.day))
        days.set(day.day, {
          training: { complete: 0, scheduled: 0 },
          nutrition: { complete: 0, scheduled: 0 },
        });
      const total = days.get(day.day)!;
      total.training.complete += day.plan.completed;
      total.training.scheduled += day.plan.scheduled;
    }
    for (const day of item.nutrition.daily) {
      if (day.day > item.period.endedThrough) continue;
      if (!days.has(day.day))
        days.set(day.day, {
          training: { complete: 0, scheduled: 0 },
          nutrition: { complete: 0, scheduled: 0 },
        });
      const total = days.get(day.day)!;
      if (day.hasPlan) {
        total.nutrition.scheduled += 1;
        total.nutrition.complete += Number(day.completeness === "complete");
      }
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, values]) => ({
      day,
      training: rate(values.training.complete, values.training.scheduled),
      nutrition: rate(values.nutrition.complete, values.nutrition.scheduled),
    }));
}

function dailyOption(points: DailyPoint[], kind: Kind): EChartsCoreOption {
  return {
    animation: false,
    grid: { top: 6, right: 4, bottom: 22, left: 4 },
    tooltip: { trigger: "axis", confine: true, formatter: "{b}<br/>{a}：{c}%" },
    xAxis: {
      type: "category",
      data: points.map((point) => point.day.slice(5).replace("-", "/")),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "#8a8881", fontSize: 10, interval: 0, margin: 8 },
    },
    yAxis: { type: "value", min: 0, max: 100, show: false },
    series: [
      {
        name: kind === "training" ? "训练完成率" : "营养记录齐全率",
        type: "bar",
        data: points.map((point) =>
          point[kind] === 0
            ? {
                value: 0,
                label: {
                  show: true,
                  position: "top",
                  formatter: "0%",
                  fontSize: 9,
                  color: "#8a8881",
                },
              }
            : point[kind],
        ),
        barMaxWidth: 18,
        itemStyle: {
          color: kind === "training" ? "#bb3d21" : "#55564f",
          borderRadius: [4, 4, 0, 0],
        },
        emphasis: { itemStyle: { opacity: 0.8 } },
      },
    ],
  };
}

function StudentRate({
  value,
  label,
}: {
  value: number | null;
  label: string;
}) {
  return (
    <div
      className="execution-student-rate"
      title={label + " " + percent(value)}
    >
      {value == null ? (
        <span className="execution-no-plan">—</span>
      ) : (
        <>
          <Progress
            className="h-1"
            value={value}
            aria-label={label}
            aria-valuenow={value}
            aria-valuemin={0}
            aria-valuemax={100}
          />
          <small>{percent(value)}</small>
        </>
      )}
    </div>
  );
}

export function ExecutionOverview({
  students,
  actor,
}: {
  students: Student[];
  actor: string;
}) {
  const queries = useQueries({
    queries: students.map((student) =>
      progressQuery(actor, student.studentId, 7, student.id),
    ),
  });
  // Count only successfully loaded responses from the same reporting window.
  const reference = queries.find(
    (query) => query.isSuccess && !query.isError,
  )?.data;
  const referenceKey = reference ? periodKey(reference) : undefined;
  const rows = students.map((student, index) => {
    const query = queries[index];
    const data =
      query.isSuccess &&
      !query.isError &&
      query.data &&
      periodKey(query.data) === referenceKey
        ? query.data
        : undefined;
    return { student, query, data };
  });
  const loaded = rows.flatMap((row) => (row.data ? [row.data] : []));
  const summary = loaded.reduce(
    (total, data) => ({
      trainingComplete:
        total.trainingComplete + data.training.ended.plan.completed,
      trainingScheduled:
        total.trainingScheduled + data.training.ended.plan.scheduled,
      nutritionComplete:
        total.nutritionComplete +
        data.nutrition.ended.recordCompleteness.completeDays,
      nutritionScheduled:
        total.nutritionScheduled +
        data.nutrition.ended.recordCompleteness.scheduledDays,
    }),
    {
      trainingComplete: 0,
      trainingScheduled: 0,
      nutritionComplete: 0,
      nutritionScheduled: 0,
    },
  );
  const points = dailyPoints(loaded);
  const trainingOption = dailyOption(points, "training");
  const nutritionOption = dailyOption(points, "nutrition");
  const pending = queries.some((query) => query.isPending);
  const error =
    queries.find((query) => isAccessFailure(query.error))?.error ??
    queries.find((query) => query.error)?.error;
  const metrics = [
    {
      kind: "training" as const,
      label: "训练完成",
      icon: Dumbbell,
      complete: summary.trainingComplete,
      scheduled: summary.trainingScheduled,
      unit: "次",
      option: trainingOption,
    },
    {
      kind: "nutrition" as const,
      label: "营养记录齐全",
      icon: Utensils,
      complete: summary.nutritionComplete,
      scheduled: summary.nutritionScheduled,
      unit: "人日",
      option: nutritionOption,
    },
  ];
  return (
    <Card className="execution-overview gap-0 py-0">
      <header className="execution-overview-heading">
        <h2>近7日执行 · 本组{students.length}人</h2>
        <span role="status">
          {loaded.length < students.length
            ? `已载入 ${loaded.length}/${students.length} 人`
            : null}
          {reference && (
            <small>
              截至 {reference.period.endedThrough.slice(5).replace("-", "/")}
            </small>
          )}
        </span>
      </header>
      {error && (
        <div className="execution-overview-error px-4 pb-2 text-xs">
          <ErrorNotice error={error} />
        </div>
      )}
      <div className="execution-overview-metrics">
        {metrics.map((metric) => (
          <section className="execution-overview-metric" key={metric.kind}>
            <div className="execution-overview-metric-heading">
              {loaded.length ? (
                <CompletionRing
                  value={rate(metric.complete, metric.scheduled)}
                  label={metric.label}
                  size={56}
                />
              ) : pending ? (
                <Skeleton className="size-14 rounded-full" />
              ) : (
                <span
                  className="execution-no-plan grid size-14 place-items-center"
                  aria-hidden="true"
                >
                  —
                </span>
              )}
              <div className="execution-overview-value">
                <h3>
                  <metric.icon size={14} aria-hidden="true" />
                  {metric.label}
                </h3>
                {loaded.length ? (
                  <p>
                    <strong>{metric.complete}</strong>
                    <span>
                      {" "}
                      / {metric.scheduled} {metric.unit}
                    </span>
                  </p>
                ) : (
                  <p>{pending ? "读取中…" : "暂无数据"}</p>
                )}
              </div>
            </div>
            {loaded.length ? (
              <ChartCanvas
                option={metric.option}
                height={92}
                label={
                  metric.label +
                  "按日比例：" +
                  points
                    .map(
                      (point) => point.day + " " + percent(point[metric.kind]),
                    )
                    .join("，")
                }
              />
            ) : (
              <div
                className="execution-overview-chart-empty"
                style={{ height: 92 }}
                aria-hidden="true"
              />
            )}
          </section>
        ))}
      </div>
      <div className="execution-overview-students">
        <div className="execution-overview-columns" aria-hidden="true">
          <span>本组学员</span>
          <span>训练</span>
          <span>营养</span>
        </div>
        {rows.map(({ student, query, data }) =>
          data ? (
            <Link
              className="execution-overview-student"
              key={student.id}
              to={`/coach/students/${student.studentId}/progress?relationshipId=${student.id}`}
            >
              <span className="execution-student-name">
                {student.name}
                <ArrowUpRight size={12} aria-hidden="true" />
              </span>
              <StudentRate
                value={data.training.ended.plan.completionRate}
                label={student.name + "训练完成率"}
              />
              <StudentRate
                value={data.nutrition.ended.recordCompleteness.rate}
                label={student.name + "营养记录齐全率"}
              />
            </Link>
          ) : (
            <div className="execution-overview-student" key={student.id}>
              <span className="execution-student-name">{student.name}</span>
              <span className="execution-student-status" role="status">
                {query.isPending ? "读取中…" : "暂未载入"}
              </span>
              {!query.isPending && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={"重新载入" + student.name + "的进度"}
                  onClick={() => void query.refetch()}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                </Button>
              )}
            </div>
          ),
        )}
        {!students.length && (
          <p className="execution-overview-empty">选择学员查看执行情况</p>
        )}
      </div>
    </Card>
  );
}
