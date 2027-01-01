import { OverviewDashboard } from "./Overview";
import {NoteSheet} from "./NoteSheet";
import { useMemo,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLoaderData, useParams, useSearchParams } from "react-router";
import { Button } from "../../preview/ui/button";
import { DataTable } from "../../preview/components/data-table";
import { makeColumns, toolbar } from "../../preview/student-table";
import { useRoster, ExecutionMenu } from "./Students";
import { api, type Identity } from "../api";
import { checked, ErrorNotice } from "../requests";
import { profileQuery } from "../private-queries";
import { progressQuery } from "../progress/queries";
import { businessToday, type Version } from "../plans/types";
export function Students() {
  const list = useRoster();
  const [note,setNote]=useState<string|null>(null);
  const columns=useMemo(()=>makeColumns(true,s=><ExecutionMenu student={s}/>,s=>setNote(s.id)),[]);
  return (
    <section className="roster-page">
      <header className="roster-heading">
        <h1>学员名单</h1>
        {list.data && !list.error && (
          <span className="roster-count">{list.data.students.length} 人</span>
        )}
      </header>
      <ErrorNotice error={list.error} />
      {list.isPending ? (
        <p role="status">正在核对指导关系和档案…</p>
      ) : list.isError ? (
        <Button variant="outline" onClick={() => list.refetch()}>
          重新加载
        </Button>
      ) : (
        <div className="roster">
          <DataTable
            columns={columns}
            data={list.data.students}
            pageSize={8}
            rowId={(s) => s.id}
            toolbar={toolbar}
          />
        </div>
      )}
      <NoteSheet relationshipId={note} close={()=>setNote(null)}/>
    </section>
  );
}
export { CoachDashboard as Dashboard } from "./dashboard/CoachDashboard";
async function activePlans(
  studentId: string,
  relationshipId: string,
  day: string,
  signal: AbortSignal,
) {
  const current: Partial<Record<Version["kind"], Version>> = {};
  let cursor: string | undefined;
  do {
    const page: { items: Version[]; nextCursor: string | null } = checked(
      await api.GET("/api/v1/students/{studentId}/plan-versions", {
        signal,
        params: { path: { studentId }, query: { relationshipId, cursor } },
      }),
    );
    for (const v of page.items)
      if (
        v.effectiveFrom &&
        v.effectiveTo &&
        v.effectiveFrom <= day &&
        v.effectiveTo >= day
      )
        current[v.kind] = v;
    cursor = page.nextCursor ?? undefined;
  } while (cursor && !(current.training && current.nutrition));
  return current;
}
export function Overview() {
  const me = useLoaderData<Identity>();
  const { studentId = "" } = useParams();
  const [params] = useSearchParams();
  const rel = params.get("relationshipId") || undefined;
  const profile = useQuery({
    ...profileQuery(me.id, studentId, rel),
    refetchOnMount: false,
  });
  const relationshipId = profile.data?.relationshipId || rel;
  const today = businessToday();
  const stats = useQuery({
    ...progressQuery(me.id, studentId, 7, relationshipId),
    enabled: !!relationshipId,
  });
  const plans = useQuery({
    queryKey: ["active-plans", me.id, studentId, relationshipId, today],
    enabled: !!relationshipId,
    queryFn: ({ signal }) =>
      activePlans(studentId, relationshipId!, today, signal),
  });
  const cal = useQuery({
    queryKey: ["today", me.id, studentId, relationshipId, today],
    enabled: !!relationshipId,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          signal,
          params: {
            path: { studentId },
            query: { from: today, to: today, relationshipId },
          },
        }),
      ),
  });
  const error = profile.error ?? stats.error ?? plans.error ?? cal.error;
  if (error)
    return (
      <div className="card">
        <ErrorNotice error={error} />
        <Button onClick={() => { void Promise.all([profile.refetch(), stats.refetch(), plans.refetch(), cal.refetch()]); }}>重新加载</Button>
      </div>
    );
  if (
    !profile.data ||
    !stats.data ||
    !cal.data ||
    !plans.data ||
    !relationshipId
  )
    return <p role="status">正在核对学员资料与执行记录…</p>;
  return <OverviewDashboard
    key={studentId + relationshipId}
    actor={me.id}
    studentId={studentId}
    relationshipId={relationshipId}
    profile={profile.data}
    data={stats.data}
    plans={plans.data}
    calendar={cal.data}
  />;
}
