import { useState } from "react";
import { Link } from "react-router";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Utensils,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleX,
  CircleAlert,
  Clock3,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import type { components } from "../api.generated";
import { addDays, businessToday, weekStart } from "../plans/types";
import { formatted } from "../plans/nutrition-types";
import { statuses } from "../workouts/status";
import { TrainingSession, NutritionPlan } from "./PlanVersion";
type Data = components["schemas"]["CalendarView"];
type Entry = Data["items"][number];
function nutritionStatus(entry: Extract<Entry, { kind: "nutrition" }>) {
  return entry.actual?.confirmed
    ? "已确认"
    : entry.actual
      ? entry.actual.missingMeals === 0
        ? "待确认"
        : "部分记录"
      : entry.day < businessToday()
        ? "未记录"
        : entry.day > businessToday()
          ? "已安排"
          : "待记录";
}
export function PlanWeek({
  onCreate,
  data,
  from,
  setFrom,
  studentId,
  relationshipId,
}: {
  onCreate?: () => void;
  data?: Data;
  from: string;
  setFrom: (d: string) => void;
  studentId: string;
  relationshipId?: string;
}) {
  const [selection, select] = useState<Entry>();
  const candidate =
    selection &&
    data?.items.find(
      (item) =>
        item.versionId === selection.versionId &&
        item.day === selection.day &&
        item.kind === selection.kind,
    );
  const selected: Entry | undefined =
    candidate?.kind === "training" && selection?.kind === "training"
      ? candidate.workouts.some(
          (workout) => workout.id === selection.workouts[0]?.id,
        )
        ? {
            ...candidate,
            workouts: candidate.workouts.filter(
              (workout) => workout.id === selection.workouts[0]?.id,
            ),
            actual: candidate.actual?.filter(
              (actual) => actual.slotId === selection.workouts[0]?.id,
            ),
          }
        : undefined
      : candidate;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="plan-week">
      <div className="week-heading">
        <div>
          <h2>一周安排</h2>
          <span className="week-range">
            {from.replaceAll("-", ".")} —{" "}
            {addDays(from, 6).slice(5).replace("-", ".")}
          </span>
        </div>
        <div className="week-controls">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="上一周"
            onClick={() => setFrom(addDays(from, -7))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFrom(weekStart(businessToday()))}
          >
            本周
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="下一周"
            onClick={() => setFrom(addDays(from, 7))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
          <input
            aria-label="查看周起始日期"
            type="date"
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
            className="week-date"
          />
        </div>
      </div>
      <div className="week-scroll">
        <div
          className={
            "week-grid " + (data && !data.items.length ? "week-grid-empty" : "")
          }
        >
          {days.map((date) => {
            const entries = data?.items.filter((d) => d.day === date) || [];
            return (
              <section className="week-column" key={date} aria-label={date}>
                <header>
                  <span>
                    周
                    {
                      "日一二三四五六"[
                        new Date(date + "T00:00:00Z").getUTCDay()
                      ]
                    }
                  </span>
                  <strong
                    className={date === businessToday() ? "is-today" : ""}
                  >
                    {date.slice(8)}
                  </strong>
                </header>
                <div className="week-entries">
                  {entries.length === 0 && (
                    <span className="week-empty">{data ? "—" : "…"}</span>
                  )}
                  {entries.map((e) =>
                    e.kind === "training" ? (
                      e.workouts.map((w) => {
                        const actual = e.actual?.find((a) => a.slotId === w.id);
                        const label = actual
                          ? statuses[actual.status]
                          : date < businessToday()
                            ? "未记录"
                            : date === businessToday()
                              ? "待执行"
                              : "已安排";
                        const StatusIcon =
                          actual?.status === "completed"
                            ? CircleCheck
                            : actual?.status === "skipped"
                              ? CircleX
                              : actual?.status === "partial"
                                ? CircleDashed
                                : actual
                                  ? Clock3
                                  : date < businessToday()
                                    ? CircleAlert
                                    : Circle;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            className="week-event"
                            aria-label={date + " " + w.title + "：" + label}
                            title={w.title + " · " + label}
                            onClick={() =>
                              select({
                                ...e,
                                workouts: [w],
                                actual: actual ? [actual] : [],
                              })
                            }
                          >
                            <Dumbbell aria-hidden="true" size={15} />
                            <span>
                              <span className="week-event-title">
                                <strong>{w.title}</strong>
                                <StatusIcon size={13} aria-hidden="true" />
                              </span>
                              <small>
                                {w.exercises.length} 动作 ·{" "}
                                {w.exercises.reduce(
                                  (n, x) => n + x.sets.length,
                                  0,
                                )}{" "}
                                组
                              </small>
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <button
                        key={e.versionId}
                        type="button"
                        className="week-event"
                        title={nutritionStatus(e)}
                        aria-label={date + " 营养安排：" + nutritionStatus(e)}
                        onClick={() => select(e)}
                      >
                        <Utensils aria-hidden="true" size={15} />
                        <span>
                          <span className="week-event-title">
                            <strong>营养安排</strong>
                            {e.actual?.confirmed ? (
                              <CircleCheck size={13} aria-hidden="true" />
                            ) : e.actual && e.actual.missingMeals === 0 ? (
                              <Clock3 size={13} aria-hidden="true" />
                            ) : e.actual ? (
                              <CircleDashed size={13} aria-hidden="true" />
                            ) : date < businessToday() ? (
                              <CircleAlert size={13} aria-hidden="true" />
                            ) : (
                              <Circle size={13} aria-hidden="true" />
                            )}
                          </span>
                          <small>
                            {formatted(e.nutrition.targets.energyKcal, true)}{" "}
                            kcal
                          </small>
                        </span>
                      </button>
                    ),
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {data && !data.items.length && (
        <div className="week-empty-state">
          <CalendarDays size={28} aria-hidden="true" />
          <div>
            <strong>本周暂无安排</strong>
            <p>从训练或营养计划开始编排</p>
          </div>
          {onCreate && (
            <Button size="sm" variant="outline" onClick={onCreate}>
              新建计划
            </Button>
          )}
        </div>
      )}
      <div className="week-legend">
        <span>
          <Dumbbell aria-hidden="true" size={14} />
          训练
        </span>
        <span>
          <Utensils aria-hidden="true" size={14} />
          营养
        </span>
        <span className="ml-auto">北京时间</span>
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        <DialogContent
          className="desk plan-event-dialog flex flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
          style={{ height: "min(620px, calc(100dvh - 32px))" }}
        >
          <DialogHeader className="shrink-0 px-5 py-4 pr-12">
            <DialogTitle>
              {selected?.kind === "training"
                ? selected.workouts[0]?.title
                : "营养安排"}
            </DialogTitle>
            <DialogDescription>
              {selected?.day}
              {selected?.kind === "nutrition"
                ? " · 目标 " +
                  formatted(selected.nutrition.targets.energyKcal, true) +
                  " kcal"
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {selected?.kind === "training"
              ? selected.workouts.map((workout) => (
                  <TrainingSession
                    key={workout.id}
                    workout={workout}
                    hideHeading
                  />
                ))
              : selected && (
                  <NutritionPlan
                    meals={selected.nutrition.meals}
                    energy={selected.nutrition.targets.energyKcal}
                    hideHeading
                  />
                )}
          </div>
          {selected && (
            <footer className="plan-event-footer">
              {selected.kind === "training" ? (
                selected.workouts.map((workout) => {
                  const actual = selected.actual?.find(
                    (item) => item.slotId === workout.id,
                  );
                  return actual ? (
                    <Button key={workout.id} variant="ghost" size="sm" asChild>
                      <Link to={"/coach/workouts/" + actual.id}>
                        实际记录
                        <ArrowUpRight aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : (
                    <span className="plan-event-no-record" key={workout.id}>
                      <Circle size={13} aria-hidden="true" />
                      暂无实际记录
                    </span>
                  );
                })
              ) : (
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    to={
                      "/coach/students/" +
                      studentId +
                      "/nutrition?day=" +
                      selected.day +
                      (relationshipId
                        ? "&relationshipId=" + relationshipId
                        : "")
                    }
                  >
                    当日饮食
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </Button>
              )}
              <Button variant="outline" size="sm" asChild>
                <Link to={"/coach/plan-versions/" + selected.versionId}>
                  完整计划
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            </footer>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
