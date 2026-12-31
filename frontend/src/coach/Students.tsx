import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useNavigate } from "react-router";
import { ChartNoAxesColumn, ChevronsUpDown, Check } from "lucide-react";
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
}: {
  name?: string;
  me: Identity;
  id: string;
  section: string;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const list = useRoster(open, me);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          aria-label="切换学员"
          variant="ghost"
          className="-ml-2 gap-2 px-2"
        >
          {name && (
            <Avatar>
              <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
            </Avatar>
          )}
          <span className="max-w-32 truncate font-semibold" title={name}>
            {name || "切换学员"}
          </span>
          <ChevronsUpDown
            aria-hidden="true"
            className="text-muted-foreground"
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
}: {
  student: Student;
  compact?: boolean;
}) {
  const me = useLoaderData<Identity>();
  const result = useQuery({
    ...progressQuery(me.id, student.studentId, 7, student.id),
    gcTime: 0,
  });
  if (result.isError)
    return compact ? (
      <span className="text-xs text-muted-foreground">暂不可用</span>
    ) : (
      <ErrorNotice error={result.error} />
    );
  if (result.isPending)
    return <span className="text-xs text-muted-foreground">读取中…</span>;
  const { training, nutrition, period } = result.data;
  const t = training.ended.plan,
    n = nutrition.ended.recordCompleteness;
  const rate = (v: number | null | undefined) => (v == null ? "—" : v + "%");
  if (compact)
    return (
      <span
        className="ml-auto grid w-30 shrink-0 grid-cols-2 text-right text-xs tabular-nums text-muted-foreground"
        title="训练完成率 / 饮食记录完整率"
      >
        <span>{rate(t.completionRate)}</span>
        <span>{rate(n.rate)}</span>
      </span>
    );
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
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={s.name + "的执行摘要"}>
          <ChartNoAxesColumn aria-hidden="true" />近 7 日
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-4" align="end">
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
  );
}
