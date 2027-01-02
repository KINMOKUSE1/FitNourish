import {
  CalendarDays,
  Check,
  CircleDashed,
  Clock3,
  Minus,
  X,
  Dumbbell,
  Utensils,
} from "lucide-react";
import type { components } from "../api.generated";
import { Link } from "react-router";
import { Button } from "../../preview/ui/button";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "../../preview/ui/popover";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../preview/ui/card";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "../../preview/ui/tooltip";
import { completenessLabels } from "../progress/labels";
import { formatted } from "../plans/nutrition-types";

type Data = components["schemas"]["ProgressView"];
type TrainingDay = Data["training"]["daily"][number];
type NutritionDay = Data["nutrition"]["daily"][number];
type State = {
  code: "done" | "partial" | "missed" | "idle" | "pending" | "future";
  label: string;
};
function trainingState(day: TrainingDay, ended: string, today: string): State {
  const p = day.plan;
  if (day.day > today) return { code: "future", label: "未来安排" };
  if (!p.scheduled)
    return day.actual.workoutCount
      ? { code: "done", label: "已记录自主训练" }
      : { code: "idle", label: "无训练安排" };
  if (p.completed === p.scheduled) return { code: "done", label: "已完成" };
  if (p.completed || p.partial) return { code: "partial", label: "部分完成" };
  if (p.skipped === p.scheduled) return { code: "missed", label: "已跳过" };
  if (day.day <= ended && p.missed) return { code: "missed", label: "漏练" };
  return { code: "pending", label: "待完成" };
}
function nutritionState(
  day: NutritionDay | undefined,
  ended: string,
  today: string,
): State {
  if (!day) return { code: "idle", label: "无营养安排" };
  if (day.day > today) return { code: "future", label: "未来安排" };
  if (day.completeness === "no_plan")
    return {
      code: "idle",
      label: day.actual ? "已记录自主饮食" : "无营养安排",
    };
  const code =
    day.completeness === "complete"
      ? "done"
      : day.completeness === "partial"
        ? "partial"
        : day.completeness === "missing" && day.day <= ended
          ? "missed"
          : "pending";
  return { code, label: completenessLabels[day.completeness] };
}
const icons = {
  done: Check,
  partial: CircleDashed,
  missed: X,
  idle: Minus,
  pending: Clock3,
  future: Minus,
};
export function WeeklyActivity({
  data,
  link,
  windowStart,
  windowSize,
  compact = false,
}: {
  data: Data;
  link: (page: string, day?: string) => string;
  windowStart?: number;
  windowSize?: number;
  compact?: boolean;
}) {
  const start = windowStart ?? 0;
  const days =
    windowStart === undefined && windowSize === undefined
      ? data.training.daily
      : data.training.daily.slice(
          start,
          windowSize === undefined ? undefined : start + windowSize,
        );
  return (
    <TooltipProvider delayDuration={250}>
      <Card
        className="overview-card weekly-activity"
        style={compact ? { paddingBlock: 12, gap: 8 } : undefined}
      >
        <CardHeader style={compact ? { paddingInline: 16 } : undefined}>
          <CardTitle role="heading" aria-level={2} className="text-sm">
            <CalendarDays size={16} aria-hidden="true" />
            一周执行
          </CardTitle>
          <span className="overview-card-meta text-xs">
            {days.length > 0
              ? days[0].day.slice(5) +
                " — " +
                days[days.length - 1].day.slice(5)
              : "暂无日期"}
          </span>
        </CardHeader>
        <CardContent style={compact ? { paddingInline: 16 } : undefined}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-12 px-0 py-1 text-left text-sm">
                  <span className="sr-only">类别</span>
                </TableHead>
                {days.map((day) => (
                  <TableHead
                    key={day.day}
                    className={
                      "h-12 px-1 py-1 text-center text-sm " +
                      (day.day === data.period.end ? "activity-today" : "")
                    }
                  >
                    <span>
                      {new Date(day.day + "T12:00:00+08:00").toLocaleDateString(
                        "zh-CN",
                        { timeZone: "Asia/Shanghai", weekday: "short" },
                      )}
                    </span>
                    <small>{day.day.slice(5).replace("-", "/")}</small>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(["training", "nutrition"] as const).map((kind) => (
                <TableRow key={kind}>
                  <TableCell className="h-11 px-0 py-1 text-left text-sm">
                    <span className="activity-row-label">
                      {kind === "training" ? (
                        <Dumbbell size={16} aria-hidden="true" />
                      ) : (
                        <Utensils size={16} aria-hidden="true" />
                      )}
                      {kind === "training" ? "训练" : "营养"}
                    </span>
                  </TableCell>
                  {days.map((day) => {
                    const nutrient = data.nutrition.daily.find(
                      (n) => n.day === day.day,
                    );
                    const state =
                      kind === "training"
                        ? trainingState(
                            day,
                            data.period.endedThrough,
                            data.period.end,
                          )
                        : nutritionState(
                            nutrient,
                            data.period.endedThrough,
                            data.period.end,
                          );
                    const Icon = icons[state.code];
                    return (
                      <TableCell
                        key={day.day}
                        className="h-11 px-1 py-1 text-center"
                      >
                        <Tooltip>
                          <Popover>
                            <TooltipTrigger asChild>
                              <PopoverTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className={
                                    "activity-cell size-8 rounded-lg p-0 " +
                                    state.code
                                  }
                                  aria-label={
                                    day.day +
                                    " " +
                                    (kind === "training" ? "训练" : "营养") +
                                    "：" +
                                    state.label
                                  }
                                >
                                  <Icon className="size-4" aria-hidden="true" />
                                </Button>
                              </PopoverTrigger>
                            </TooltipTrigger>
                            <PopoverContent
                              className="desk activity-popover"
                              align="center"
                            >
                              <h3>
                                {day.day} ·{" "}
                                {kind === "training" ? "训练" : "营养"}
                              </h3>
                              <p>{state.label}</p>
                              <dl>
                                {kind === "training" ? (
                                  <>
                                    <div>
                                      <dt>计划训练</dt>
                                      <dd>
                                        {day.plan.completed} /{" "}
                                        {day.plan.scheduled} 次
                                      </dd>
                                    </div>
                                    <div>
                                      <dt>有效组</dt>
                                      <dd>{day.actual.savedSets} 组</dd>
                                    </div>
                                    {day.actual.weightedReps > 0 && (
                                      <div>
                                        <dt>负重容量</dt>
                                        <dd>
                                          {formatted(day.actual.volumeKg)} kg
                                        </dd>
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    <div>
                                      <dt>实际能量</dt>
                                      <dd>
                                        {nutrient?.actual
                                          ? formatted(
                                              nutrient.actual.energyKcal,
                                              true,
                                            ) + " kcal"
                                          : "—"}
                                      </dd>
                                    </div>
                                    <div>
                                      <dt>目标能量</dt>
                                      <dd>
                                        {nutrient?.targets
                                          ? formatted(
                                              nutrient.targets.energyKcal,
                                              true,
                                            ) + " kcal"
                                          : "—"}
                                      </dd>
                                    </div>
                                  </>
                                )}
                              </dl>
                              <Button variant="outline" size="sm" asChild>
                                <Link
                                  to={link(
                                    kind === "training"
                                      ? "workouts"
                                      : "nutrition",
                                    kind === "nutrition" ? day.day : undefined,
                                  )}
                                >
                                  {kind === "training"
                                    ? "查看训练记录"
                                    : "查看当日饮食"}
                                </Link>
                              </Button>
                            </PopoverContent>
                          </Popover>
                          <TooltipContent>
                            {day.day} · {state.label}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}
