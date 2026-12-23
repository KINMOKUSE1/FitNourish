import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { api, type Identity } from "../api";
import { profileQuery } from "../private-queries";
import { progressQuery } from "../progress/queries";
import { checked, ErrorNotice, isAccessFailure } from "../requests";
import { businessToday, addDays } from "../plans/types";
import { ArrowUpRight, Dumbbell, Salad, ClipboardList } from "lucide-react";
export function StudentOverview() {
  const me = useLoaderData<Identity>(),
    { studentId = "" } = useParams(),
    [s] = useSearchParams(),
    rel = s.get("relationshipId") ?? undefined;
  const profile = useQuery(profileQuery(me.id, studentId, rel)),
    progress = useQuery(progressQuery(me.id, studentId, 7, rel)),
    today = businessToday();
  const cal = useQuery({
    queryKey: ["overview-calendar", me.id, studentId, rel, today],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          params: {
            path: { studentId },
            query: { from: today, to: addDays(today, 6), relationshipId: rel },
          },
        }),
      ),
  });
  const error = profile.error ?? progress.error ?? cal.error,
    base = "/coach/students/" + studentId,
    qs = rel ? "?relationshipId=" + rel : "";
  if (isAccessFailure(error)) return <ErrorNotice error={error} />;
  return (
    <section className="student-overview">
      <div className="page-title">
        <div>
          <span className="eyebrow">STUDENT OVERVIEW</span>
          <h1>{profile.data?.basic.displayName || "学员概览"}</h1>
        </div>
        <Link className="primary-link" to={base + "/plans" + qs}>
          调整计划
          <ArrowUpRight />
        </Link>
      </div>
      <ErrorNotice error={error} />
      <div className="metric-strip">
        <div>
          <Dumbbell />
          <span>近 7 日训练完成</span>
          <strong>
            {progress.data?.training.ended.plan.completionRate ?? "—"}%
          </strong>
        </div>
        <div>
          <Salad />
          <span>饮食记录齐全</span>
          <strong>
            {progress.data?.nutrition.ended.recordCompleteness.rate ?? "—"}%
          </strong>
        </div>
        <Link to={base + "/profile" + qs}>
          <ClipboardList />
          个人档案
          <ArrowUpRight />
        </Link>
      </div>
      <div className="dashboard-grid">
        <section className="surface">
          <div className="section-title">
            <h2>接下来一周</h2>
            <Link to={base + "/calendar" + qs}>
              日历
              <ArrowUpRight />
            </Link>
          </div>
          {cal.isPending && <p role="status">正在加载日程…</p>}
          {cal.data?.items.length === 0 && (
            <div className="empty-state">
              <Dumbbell />
              <h3>还没有计划安排</h3>
              <Link to={base + "/plans" + qs}>新建计划</Link>
            </div>
          )}
          {cal.data?.items.map((d) => (
            <div className="agenda-item" key={d.versionId + d.day}>
              <time>{d.day.slice(5)}</time>
              {d.kind === "training" ? <Dumbbell /> : <Salad />}
              <Link to={"/coach/plan-versions/" + d.versionId}>
                <strong>
                  {d.kind === "training"
                    ? d.workouts.map((w) => w.title).join("、")
                    : "营养安排"}
                </strong>
              </Link>
              <ArrowUpRight />
            </div>
          ))}
        </section>
        <section className="surface">
          <div className="section-title">
            <h2>资料准备</h2>
            <Link to={base + "/profile" + qs}>
              查看
              <ArrowUpRight />
            </Link>
          </div>
          {profile.data && (
            <>
              <div className="energy-total">
                <strong>{profile.data.completion.percent}</strong>
                <span>%</span>
              </div>
              <div className="settings-list">
                {(["training", "nutrition"] as const).map((k) => (
                  <div className="readiness-row" key={k}>
                    <strong>
                      {k === "training" ? "训练资料" : "营养资料"}
                    </strong>
                    <span className="status-badge">
                      {profile.data!.readiness[k].ready ? "已齐全" : "待补充"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
      <div className="quick-grid">
        <Link to={base + "/workouts" + qs}>
          <Dumbbell />
          训练历史
          <ArrowUpRight />
        </Link>
        <Link to={base + "/nutrition" + qs}>
          <Salad />
          饮食记录
          <ArrowUpRight />
        </Link>
        <Link to={base + "/progress" + qs}>
          <ClipboardList />
          进度与复盘
          <ArrowUpRight />
        </Link>
      </div>
    </section>
  );
}
