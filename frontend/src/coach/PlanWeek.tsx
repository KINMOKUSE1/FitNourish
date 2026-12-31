import { useState } from "react";
import { Link } from "react-router";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Utensils,
  Check,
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
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import { WorkoutDetails } from "../plans/Calendar";
import { CalendarEntry } from "../workouts/CalendarEntry";
type Data = components["schemas"]["CalendarView"];
type Entry = Data["items"][number];
export function PlanWeek({
  onCreate,
  data,
  from,
  setFrom,
  studentId,
  relationshipId,
}: {
  onCreate?:()=>void;
  data?: Data;
  from: string;
  setFrom: (d: string) => void;
  studentId: string;
  relationshipId?: string;
}) {
  const [selected, select] = useState<Entry>();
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
        <div className={"week-grid "+(data&&!data.items.length?"week-grid-empty":"")}>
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
                        return (
                          <button
                            key={w.id}
                            className="week-event"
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
                              <strong>{w.title}</strong>
                              <small>
                                {w.exercises.length} 动作 ·{" "}
                                {w.exercises.reduce(
                                  (n, x) => n + x.sets.length,
                                  0,
                                )}{" "}
                                组
                              </small>
                              <small className="event-status">
                                {actual?.status === "completed" ? (
                                  <>
                                    <Check aria-hidden="true" size={12} />
                                    已完成
                                  </>
                                ) : actual ? (
                                  "已记录"
                                ) : date < businessToday() ? (
                                  "未记录"
                                ) : date === businessToday() ? (
                                  "待执行"
                                ) : (
                                  "已安排"
                                )}
                              </small>
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <button
                        key={e.versionId}
                        className="week-event"
                        onClick={() => select(e)}
                      >
                        <Utensils aria-hidden="true" size={15} />
                        <span>
                          <strong>营养安排</strong>
                          <small>
                            {formatted(e.nutrition.targets.energyKcal, true)}{" "}
                            kcal
                          </small>
                          <small className="event-status">
                            {e.actual?.confirmed ? (
                              <>
                                <Check aria-hidden="true" size={12} />
                                已确认
                              </>
                            ) : e.actual ? (
                              "已记录"
                            ) : date < businessToday() ? (
                              "未记录"
                            ) : (
                              "待记录"
                            )}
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
      {data&&!data.items.length&&<div className="week-empty-state"><CalendarDays size={28} aria-hidden="true"/><div><strong>本周暂无安排</strong><p>从训练或营养计划开始编排</p></div>{onCreate&&<Button size="sm" variant="outline" onClick={onCreate}>新建计划</Button>}</div>}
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
        <DialogContent className="desk card plan-detail max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selected?.kind === "training"
                ? selected.workouts[0]?.title
                : "营养安排"}
            </DialogTitle>
            <DialogDescription>{selected?.day}</DialogDescription>
          </DialogHeader>
          {selected?.kind === "training"
            ? selected.workouts.map((w) => (
                <div className="space-y-4" key={w.id}>
                  <WorkoutDetails workout={w} />
                  <CalendarEntry
                    slotId={w.id}
                    day={selected.day}
                    actual={selected.actual?.find((a) => a.slotId === w.id)}
                  />
                </div>
              ))
            : selected && (
                <>
                  <NutritionTable day={selected.nutrition} />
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
                    查看当日实际饮食{" "}
                    <ArrowUpRight
                      className="inline size-4"
                      aria-hidden="true"
                    />
                  </Link>
                </>
              )}
          {selected && (
            <Button variant="outline" asChild>
              <Link to={"/coach/plan-versions/" + selected.versionId}>
                查看完整计划
                <ArrowUpRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NutritionTable({
  day,
}: {
  day: components["schemas"]["NutritionDayView"];
}) {
  const nutrients = [
    ["energyKcal", "能量", "kcal"],
    ["proteinG", "蛋白质", "g"],
    ["fatG", "脂肪", "g"],
    ["carbohydrateG", "碳水", "g"],
  ] as const;
  return (
    <div className="space-y-6">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>每日营养</TableHead>
            <TableHead className="text-right">目标</TableHead>
            <TableHead className="text-right">安排</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {nutrients.map(([key, label, unit]) => (
            <TableRow key={key}>
              <TableCell>
                {label}
                <span className="ml-1 text-xs text-muted-foreground">
                  ({unit})
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatted(day.targets[key], key === "energyKcal")}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatted(day.planned[key], key === "energyKcal")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {day.meals.map((meal) => (
        <section key={meal.id}>
          <div className="mb-3 flex items-center justify-between text-sm">
            <h3>{meal.name}</h3>
            <span className="text-muted-foreground">
              {formatted(meal.planned.energyKcal, true)} kcal
            </span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>食物</TableHead>
                <TableHead className="text-right">份量 (g)</TableHead>
                <TableHead className="text-right">能量 (kcal)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meal.items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="max-w-64 wrap-anywhere">
                    {item.name}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {item.grams}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatted(item.planned.energyKcal, true)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ))}
    </div>
  );
}
