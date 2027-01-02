import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Dumbbell,
  Utensils,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import {
  Table,
  TableHeader,
  TableHead,
  TableRow,
  TableBody,
  TableCell,
} from "../../preview/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import type { components } from "../api.generated";
import { ErrorNotice } from "../requests";
import { StagePanel } from "../ai/StagePanel";
import { WeeklyActivity } from "./WeeklyActivity";
import { NutritionMacroTrends } from "./NutritionMacroTrends";
import { formatted, nutrientLabels } from "../plans/nutrition-types";
import { completenessLabels } from "../progress/labels";
import type { WindowDays } from "../progress/queries";
const Chart = lazy(() => import("../progress/Chart"));
type Data = components["schemas"]["ProgressView"];
export function CoachProgress({
  data,
  error,
  studentId,
  relationshipId,
  days,
  onDays,
  reload,
}: {
  data?: Data;
  error: unknown;
  studentId: string;
  relationshipId?: string;
  days: WindowDays;
  onDays: (days: WindowDays) => void;
  reload: () => void;
}) {
  const [selected, select] = useState<string>();
  const [weeksBack, setWeeksBack] = useState(0);
  const totalDays = data?.training.daily.length || 0;
  const week = Math.min(weeksBack, Math.max(0, Math.ceil(totalDays / 7) - 1));
  const windowEnd = Math.max(0, totalDays - week * 7);
  const windowStart = Math.max(0, windowEnd - 7);
  const volume = useMemo(
    () =>
      data?.training.daily.map((d) => ({
        day: d.day,
        actual: d.actual.weightedReps > 0 ? d.actual.volumeKg : null,
      })) || [],
    [data],
  );
  const energy = useMemo(
    () =>
      data?.nutrition.daily.map((d) => ({
        day: d.day,
        actual: d.actual?.energyKcal ?? null,
        target: d.targets?.energyKcal ?? null,
      })) || [],
    [data],
  );
  const nutrition = data?.nutrition.daily.find((day) => day.day === selected);
  const url = (page: string, day?: string) => {
    const params = new URLSearchParams();
    if (relationshipId) params.set("relationshipId", relationshipId);
    if (day) params.set("day", day);
    return (
      "/coach/students/" +
      studentId +
      "/" +
      page +
      (params.size ? "?" + params.toString() : "")
    );
  };
  return (
    <section className="coach-progress">
      <div className="progress-heading">
        <div>
          <h1>训练与营养进度</h1>
          {data && (
            <p className="mt-2 text-xs text-muted-foreground">
              {data.period.start} — {data.period.end}
            </p>
          )}
        </div>
        <div className="inline-flex rounded-lg border bg-white p-1">
          {([7, 30] as const).map((n) => (
            <Button
              size="sm"
              variant="ghost"
              key={n}
              aria-pressed={days === n}
              className="aria-pressed:bg-muted"
              onClick={() => onDays(n)}
            >
              近 {n} 天
            </Button>
          ))}
        </div>
      </div>
      <ErrorNotice error={error} />
      {!!error && (
        <Button variant="outline" onClick={reload}>
          重新载入
        </Button>
      )}
      {!data && !error && <p role="status">正在载入进度…</p>}
      {data && !error && (
        <>
          <section className="progress-week-review" aria-label="按周查看执行">
            <div className="progress-week-controls">
              <span>执行节奏</span>
              <div>
                {totalDays > 7 && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="查看更早一周"
                    disabled={windowStart === 0}
                    onClick={() => setWeeksBack(week + 1)}
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                )}
                <span>
                  {week === 0 ? "最近一周" : "较早第 " + week + " 周"}
                </span>
                {totalDays > 7 && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="查看更新一周"
                    disabled={week === 0}
                    onClick={() => setWeeksBack(week - 1)}
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
            <WeeklyActivity
              compact
              data={data}
              link={url}
              windowStart={windowStart}
              windowSize={windowEnd - windowStart}
            />
          </section>
          <div className="progress-grid">
            <section className="progress-panel">
              <h2>
                <Dumbbell size={17} aria-hidden="true" />
                训练
              </h2>
              <div className="progress-metric">
                <strong>
                  {data.training.ended.plan.completionRate == null
                    ? "—"
                    : data.training.ended.plan.completionRate + "%"}
                </strong>
                <span>
                  完成率 · {data.training.ended.plan.completed} /{" "}
                  {data.training.ended.plan.scheduled} 次
                </span>
              </div>
              <div className="progress-context">
                <span>部分 {data.training.ended.plan.partial}</span>
                <span>跳过 {data.training.ended.plan.skipped}</span>
                <span>漏练 {data.training.ended.plan.missed}</span>
                <span>连续完成 {data.training.ended.plan.streak} 日</span>
              </div>
              <p className="progress-chart-label">
                每日负重容量 <span>kg</span>
              </p>
              <Suspense fallback={<p role="status">载入图表…</p>}>
                <Chart
                  height={155}
                  kind="bar"
                  points={volume}
                  label="每日实际负重容量"
                  unit="kg"
                />
              </Suspense>
            </section>
            <section className="progress-panel">
              <h2>
                <Utensils size={17} aria-hidden="true" />
                营养
              </h2>
              <div className="progress-metric">
                <strong>
                  {data.nutrition.ended.recordCompleteness.rate == null
                    ? "—"
                    : data.nutrition.ended.recordCompleteness.rate + "%"}
                </strong>
                <span>
                  记录齐全 ·{" "}
                  {data.nutrition.ended.recordCompleteness.completeDays} /{" "}
                  {data.nutrition.ended.recordCompleteness.scheduledDays} 天
                </span>
              </div>
              <div className="progress-context">
                <span>
                  未记录 {data.nutrition.ended.recordCompleteness.missingDays}{" "}
                  天
                </span>
                <span>
                  部分 {data.nutrition.ended.recordCompleteness.partialDays} 天
                </span>
                <span>
                  待确认{" "}
                  {data.nutrition.ended.recordCompleteness.unconfirmedDays} 天
                </span>
              </div>
              <p className="progress-chart-label">
                每日能量与目标 <span>kcal</span>
              </p>
              <Suspense fallback={<p role="status">载入图表…</p>}>
                <Chart
                  height={155}
                  kind="bar"
                  points={energy}
                  label="每日能量实际与目标"
                  unit="kcal"
                />
              </Suspense>
              <NutritionMacroTrends data={data} />
            </section>
          </div>
          <span className="progress-stats-through">
            统计截至 {data.period.endedThrough}
          </span>
          <div className="today-strip">
            <span className="font-medium">今天 · {data.period.end}</span>
            <span>
              <Dumbbell size={15} aria-hidden="true" />
              {data.training.today.plan.scheduled
                ? data.training.today.plan.completed +
                  " / " +
                  data.training.today.plan.scheduled +
                  " 次"
                : "今日无安排"}
            </span>
            <span>
              <Utensils size={15} aria-hidden="true" />
              {data.nutrition.today.actual
                ? formatted(data.nutrition.today.actual.energyKcal, true) +
                  " kcal"
                : "未记录"}
            </span>
            <Link to={url("nutrition", data.period.end)}>
              查看今日饮食
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <details className="progress-detail-disclosure">
            <summary>每日明细</summary>
            <div className="progress-detail-links">
              <Link to={url("workouts")}>训练历史 ↗</Link>
              <Link to={url("meals")}>饮食历史 ↗</Link>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>日期</TableHead>
                  <TableHead>完成训练</TableHead>
                  <TableHead>有效组</TableHead>
                  <TableHead>负重容量 (kg)</TableHead>
                  <TableHead>饮食记录</TableHead>
                  <TableHead className="text-right">实际能量 (kcal)</TableHead>
                  <TableHead>
                    <span className="sr-only">详情</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.training.daily.map((t) => {
                  const n = data.nutrition.daily.find(
                    (day) => day.day === t.day,
                  );
                  return (
                    <TableRow key={t.day}>
                      <TableCell className="tabular-nums">
                        {t.day}
                        {t.day === data.period.end && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            今天
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {t.plan.scheduled
                          ? t.plan.completed + " / " + t.plan.scheduled
                          : "无安排"}
                      </TableCell>
                      <TableCell>{t.actual.savedSets}</TableCell>
                      <TableCell>
                        {t.actual.weightedReps > 0
                          ? formatted(t.actual.volumeKg)
                          : "—"}
                      </TableCell>
                      <TableCell>
                        {n ? completenessLabels[n.completeness] : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {n?.actual ? formatted(n.actual.energyKcal, true) : "—"}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => select(t.day)}
                        >
                          明细
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </details>
          {relationshipId && (
            <div className="stage-workspace">
              <StagePanel
                key={studentId + relationshipId + days}
                studentId={studentId}
                relationshipId={relationshipId}
                days={days}
                unavailable={reload}
              />
            </div>
          )}
        </>
      )}
      <Dialog
        open={selected !== undefined && !!nutrition}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        <DialogContent className="desk sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>营养明细</DialogTitle>
            <DialogDescription>{nutrition?.day}</DialogDescription>
          </DialogHeader>
          {nutrition && (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>营养素</TableHead>
                    <TableHead>目标</TableHead>
                    <TableHead>实际</TableHead>
                    <TableHead>差值</TableHead>
                    <TableHead>状态</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(nutrientLabels).map(([k, label]) => {
                    const n = nutrition.nutrients[k];
                    return (
                      <TableRow key={k}>
                        <TableCell>{label}</TableCell>
                        <TableCell>
                          {formatted(n.target, k === "energyKcal")}
                        </TableCell>
                        <TableCell>
                          {formatted(n.actual, k === "energyKcal")}
                        </TableCell>
                        <TableCell>
                          {formatted(n.difference, k === "energyKcal")}
                        </TableCell>
                        <TableCell>
                          {n.inRange == null
                            ? "—"
                            : n.inRange
                              ? "达标"
                              : "未达标"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <Button variant="outline" asChild>
                <Link to={url("nutrition", nutrition.day)}>
                  查看当日饮食
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
