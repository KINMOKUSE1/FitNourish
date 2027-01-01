import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useNavigate } from "react-router";
import { ArrowUpRight, ChevronsUpDown, Check, RotateCcw } from "lucide-react";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "../../preview/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "../../preview/ui/command";
import { Button } from "../../preview/ui/button";
import { Progress } from "../../preview/ui/progress";
import { Skeleton } from "../../preview/ui/skeleton";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import { loadRoster, type Student } from "../../preview/roster";
import { progressQuery } from "../progress/queries";
import type { Identity } from "../api";
import { ErrorNotice } from "../requests";
import { formatted } from "../plans/nutrition-types";

export function useRoster(enabled = true, actor?: Identity) {
  const loaded = useLoaderData<Identity>();
  const me = actor ?? loaded;
  return useQuery({
    queryKey: ["coach-roster", me.id],
    queryFn: ({ signal }) => loadRoster(me.id, signal),
    gcTime: 0,
    enabled,
  });
}

export function SwitchStudent({
  name,
  me,
  id,
  section,
  placement = "sidebar",
}: {
  name?: string;
  me?: Identity;
  id: string;
  section: string;
  placement?: "sidebar" | "heading";
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const list = useRoster(open, me);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-label={name ? "切换学员，当前：" + name : "切换学员"}
          variant="ghost"
          className={
            placement === "heading"
              ? "h-9 min-w-0 max-w-[220px] gap-2 px-2 text-left shadow-none has-[>svg]:px-2"
              : "m-0 grid h-12 w-full min-w-0 grid-cols-[28px_minmax(0,1fr)_16px] gap-2 rounded-none px-4 py-0 text-left shadow-none hover:bg-[#f0f0f0] hover:text-[#342f28] has-[>svg]:px-4"
          }
        >
          {name && (
            <Avatar className="size-7">
              <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
            </Avatar>
          )}
          <span
            className={
              placement === "heading"
                ? "min-w-0 truncate text-sm font-semibold"
                : "min-w-0 truncate text-[13px] font-semibold"
            }
            title={name}
          >
            {name || "切换学员"}
          </span>
          <ChevronsUpDown
            aria-hidden="true"
            className="size-4 text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput placeholder="搜索学员姓名或目标…" />
          <CommandList>
            {list.error ? (
              <div className="p-4 text-sm">
                <ErrorNotice error={list.error} />
                <Button variant="outline" onClick={() => list.refetch()}>
                  重试
                </Button>
              </div>
            ) : list.isFetching ? (
              <p role="status" className="p-4 text-sm">
                正在核对指导关系…
              </p>
            ) : (
              <>
                <CommandEmpty>没有匹配的学员</CommandEmpty>
                {list.data?.students.map((s) => (
                  <CommandItem
                    key={s.id}
                    value={s.id}
                    keywords={[s.name, s.goal]}
                    onSelect={() => {
                      setOpen(false);
                      if (s.studentId !== id)
                        navigate(
                          "/coach/students/" +
                            s.studentId +
                            "/" +
                            section +
                            "?relationshipId=" +
                            s.id,
                        );
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{s.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {s.goal}
                      </div>
                    </div>
                    {id === s.studentId && <Check aria-hidden="true" />}
                  </CommandItem>
                ))}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export function RecentExecution({
  student,
  compact = false,
  enabled = true,
}: {
  student: Student;
  compact?: boolean;
  enabled?: boolean;
}) {
  const me = useLoaderData<Identity>();
  const result = useQuery({
    ...progressQuery(me.id, student.studentId, 7, student.id),
    enabled,
    gcTime: 0,
  });
  if (result.isError)
    return compact ? (
      <div className="roster-execution-error">
        <ErrorNotice error={result.error} />
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={"重新读取" + student.name + "的执行情况"}
          onClick={() => void result.refetch()}
        >
          <RotateCcw aria-hidden="true" />
        </Button>
      </div>
    ) : (
      <ErrorNotice error={result.error} />
    );
  if (result.isPending)
    return compact ? (
      <div
        className="roster-execution-metrics"
        role="status"
        aria-label="正在读取近七日执行"
      >
        <Skeleton className="h-7 w-16" />
        <Skeleton className="h-7 w-16" />
      </div>
    ) : (
      <span className="text-xs text-muted-foreground">读取中…</span>
    );
  const { training, nutrition, period } = result.data;
  const t = training.ended.plan,
    n = nutrition.ended.recordCompleteness;
  const rate = (v: number | null | undefined) => (v == null ? "—" : v + "%");
  if (compact) {
    const metrics = [
      {
        key: "training",
        label: "训练",
        value: t.completionRate,
        complete: t.completed,
        scheduled: t.scheduled,
        unit: "次",
      },
      {
        key: "nutrition",
        label: "营养",
        value: n.rate,
        complete: n.completeDays,
        scheduled: n.scheduledDays,
        unit: "天",
      },
    ];
    return (
      <div className="roster-execution-metrics">
        {metrics.map((metric) => (
          <div
            key={metric.key}
            data-kind={metric.key}
            title={
              metric.label +
              "：" +
              metric.complete +
              "/" +
              metric.scheduled +
              metric.unit +
              "，截至" +
              period.endedThrough
            }
          >
            <span>
              <small>{metric.label}</small>
              <strong>{rate(metric.value)}</strong>
            </span>
            {metric.value == null ? (
              <span className="roster-no-plan">无安排</span>
            ) : (
              <Progress
                className="h-1"
                value={metric.value}
                aria-label={
                  student.name +
                  (metric.key === "training" ? "训练完成率" : "营养记录齐全率")
                }
              />
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs text-muted-foreground">
        {period.start} 至 {period.endedThrough} · 仅已结束日期
      </p>
      <div className="flex justify-between">
        <span>训练完成率</span>
        <strong>
          {t.scheduled
            ? t.completed +
              " / " +
              t.scheduled +
              " 次 · " +
              rate(t.completionRate)
            : "无计划训练"}
        </strong>
      </div>
      <div className="flex justify-between">
        <span>饮食记录完整率</span>
        <strong>
          {n.scheduledDays
            ? n.completeDays + " / " + n.scheduledDays + " 天 · " + rate(n.rate)
            : "无计划餐日"}
        </strong>
      </div>
      <div className="border-t pt-3">
        今天已记录训练 {training.today.actual.workoutCount} 次 ·{" "}
        {nutrition.today.actual
          ? "摄入 " +
            formatted(nutrition.today.actual.energyKcal, true) +
            " kcal"
          : "饮食未记录"}
      </div>
    </div>
  );
}
export function ExecutionMenu({ student: s }: { student: Student }) {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "80px 0px" },
    );
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="roster-execution-cell" ref={host}>
      <RecentExecution student={s} compact enabled={visible || open} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={"查看" + s.name + "的执行明细"}
            title="执行明细"
          >
            <ArrowUpRight aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="desk w-80 space-y-4" align="end">
          <div className="flex items-center justify-between gap-3 text-sm">
            <strong className="truncate">{s.name}</strong>
            <Link
              className="shrink-0 text-xs underline underline-offset-4"
              to={
                "/coach/students/" +
                s.studentId +
                "/progress?relationshipId=" +
                s.id
              }
            >
              查看进度与复盘
            </Link>
          </div>
          <RecentExecution student={s} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
