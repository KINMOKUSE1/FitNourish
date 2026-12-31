import {Dumbbell,ArrowUpRight} from "lucide-react";
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from "../../preview/ui/table";
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from "../../preview/ui/select";
import {Badge} from "../../preview/ui/badge";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { workoutsQuery } from "./queries";
import { statuses } from "./status";
export function WorkoutHistory() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params, setParams] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const exerciseId = params.get("exerciseId") ?? undefined;
  const query = useInfiniteQuery({
    ...workoutsQuery(me.id, studentId, relationshipId, exerciseId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const records = query.data?.pages.flatMap((page) => page.items) ?? [];
  const choices = new Map<string, string>();
  for (const record of records)
    for (const exercise of record.exercises)
      if (!choices.has(exercise.exerciseId))
        choices.set(exercise.exerciseId, exercise.name);
  if(String(me.role)==="coach")return <section className="training-history">
   <div className="history-heading"><h1>训练记录</h1><Select value={exerciseId||"all"} onValueChange={value=>{const next=new URLSearchParams(params);if(value==="all")next.delete("exerciseId");else next.set("exerciseId",value);setParams(next)}}>
   <SelectTrigger className="w-56 bg-white" aria-label="筛选已记录的动作"><SelectValue placeholder="所有动作"/></SelectTrigger><SelectContent><SelectItem value="all">所有动作</SelectItem>{exerciseId&&!choices.has(exerciseId)&&<SelectItem value={exerciseId}>当前动作</SelectItem>}{Array.from(choices,([id,name])=><SelectItem value={id} key={id}>{name}</SelectItem>)}</SelectContent></Select></div>
   <ErrorNotice error={query.error}/>
   {query.isPending&&<p role="status">正在载入记录…</p>}
   {!isAccessFailure(query.error)&&<Table><TableHeader><TableRow><TableHead>日期</TableHead><TableHead>训练</TableHead><TableHead>状态</TableHead><TableHead className="text-right">有效组</TableHead><TableHead className="text-right">容量 (kg)</TableHead><TableHead><span className="sr-only">查看</span></TableHead></TableRow></TableHeader><TableBody>
   {records.map(r=><TableRow key={r.id}><TableCell className="text-muted-foreground tabular-nums">{r.performedOn}</TableCell><TableCell><Link className="font-medium hover:underline" to={"/coach/workouts/"+r.id}>{r.title}</Link></TableCell><TableCell><Badge variant="outline">{statuses[r.status]}</Badge></TableCell><TableCell className="text-right tabular-nums">{r.summary.savedSets}</TableCell><TableCell className="text-right tabular-nums">{r.summary.volumeKg.toLocaleString("zh-CN")}</TableCell><TableCell><Link aria-label={"查看"+r.title} to={"/coach/workouts/"+r.id}><ArrowUpRight size={16} aria-hidden="true"/></Link></TableCell></TableRow>)}
   {!query.isPending&&!records.length&&<TableRow><TableCell colSpan={6}><div className="record-empty"><Dumbbell size={32} aria-hidden="true"/><h2>{exerciseId?"没有匹配的训练":"尚无训练记录"}</h2><Link to={"/coach/students/"+studentId+"/plans"+(relationshipId?"?relationshipId="+relationshipId:"")}>查看训练安排 ↗</Link></div></TableCell></TableRow>}
   </TableBody></Table>}
   {query.hasNextPage&&<Button disabled={query.isFetchingNextPage} onClick={()=>void query.fetchNextPage()}>载入更早训练</Button>}
   </section>;
  return (
    <section className="card home">
      <h1>实际训练历史</h1>
      <p>
        <Link
          to={
            me.role === "student"
              ? "/student"
              : `/coach/students/${studentId}/profile?relationshipId=${relationshipId ?? ""}`
          }
        >
          返回{me.role === "student" ? "首页" : "学员档案"}
        </Link>
      </p>
      {me.role === "student" && (
        <p>
          <Link to="/student/workouts/new">开始自主训练</Link>
          {" · "}
          <Link to="/student/calendar">从日历开始或补录计划训练</Link>
        </p>
      )}
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button onClick={() => void query.refetch()}>重试训练历史</Button>
      )}
      {!isAccessFailure(query.error) && (
        <>
          <p>列表仅包含已经建立的实际记录，计划漏练在日历中单独标示。</p>
          <label htmlFor="history-exercise">筛选已记录的动作</label>
          <select
            id="history-exercise"
            value={exerciseId ?? ""}
            onChange={(event) => {
              const next = new URLSearchParams(params);
              if (event.target.value)
                next.set("exerciseId", event.target.value);
              else next.delete("exerciseId");
              setParams(next);
            }}
          >
            <option value="">所有动作</option>
            {exerciseId && !choices.has(exerciseId) && (
              <option value={exerciseId}>当前筛选动作</option>
            )}
            {Array.from(choices, ([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <p>筛选含此动作的训练；可先载入更早记录查找历史动作。</p>
          {records.length === 0 && <p>暂无实际训练记录。</p>}
          <ul className="record-list">
            {records.map((record) => (
              <li key={record.id}>
                <span>
                  <Link to={`/${me.role}/workouts/${record.id}`}>
                    {record.performedOn} · {record.title}
                  </Link>
                  {record.isBackfill ? " · 补录" : ""}
                  <br />
                  {statuses[record.status]} · {record.summary.savedSets} 组 ·
                  容量 {record.summary.volumeKg} kg
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {query.hasNextPage && (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          载入更早训练
        </Button>
      )}
    </section>
  );
}
