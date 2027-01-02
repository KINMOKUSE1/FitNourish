import { CalendarDays, ChevronRight, Target } from "lucide-react";
import { Link } from "react-router";
import { Progress } from "../../preview/ui/progress";
import type { components } from "../api.generated";
import { metricNumber } from "./body-display";
type Page = components["schemas"]["GoalPage"];
export function StudentGoalCard({
  page,
  edit,
  compact = false,
  to = "/student/body?tab=goals",
}: {
  page: Page;
  edit?: () => void;
  compact?: boolean;
  to?: string;
}) {
  const { current, summary } = page;
  return (
    <section className="student-goal-card">
      <div className="student-section-line">
        <h2>
          <Target size={18} />
          我的目标
        </h2>
        {edit ? (
          <button type="button" className="student-text-action" onClick={edit}>
            {current ? "调整目标" : "设定目标"}
          </button>
        ) : (
          <Link to={to}>
            查看
            <ChevronRight size={15} />
          </Link>
        )}
      </div>
      {current ? (
        <>
          <h3>{current.primaryGoal}</h3>
          {summary.progressPercent != null && (
            <div className="student-goal-bar">
              <Progress
                value={summary.progressPercent}
                aria-label="阶段体重目标进度"
                className="h-2 bg-white/70"
              />
              <span>{metricNumber(summary.progressPercent)}%</span>
            </div>
          )}
          <div className="student-goal-values">
            {[
              ["起始", summary.baselineKg],
              ["当前", summary.latestKg],
              ["目标", summary.targetKg],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <span>{label}</span>
                <strong>
                  {typeof value === "number" ? metricNumber(value) : "—"}
                  <small>{typeof value === "number" ? " kg" : ""}</small>
                </strong>
              </div>
            ))}
          </div>
          {!compact && (
            <>
              {summary.actualChangeKg != null && (
                <p className="student-goal-change">
                  阶段变化 {summary.actualChangeKg > 0 ? "+" : ""}
                  {metricNumber(summary.actualChangeKg)} kg
                </p>
              )}
              {summary.mode === "maintain" && (
                <p className="student-goal-change">保持体重，关注实际变化</p>
              )}
              {summary.mode === "no_baseline" && (
                <p className="student-goal-change">阶段开始前还没有体重记录</p>
              )}
              {summary.mode === "no_latest" && (
                <p className="student-goal-change">
                  记录一次体重，开始追踪变化
                </p>
              )}
              {current.otherGoals && (
                <p className="student-goal-other">{current.otherGoals}</p>
              )}
            </>
          )}
          {current.deadline && (
            <p className="student-goal-deadline">
              <CalendarDays size={13} />
              {current.deadline}
              {summary.daysRemaining != null
                ? summary.daysRemaining >= 0
                  ? ` · 还有${summary.daysRemaining}天`
                  : ` · 已过${-summary.daysRemaining}天`
                : ""}
            </p>
          )}
        </>
      ) : (
        <div className="student-goal-empty">
          <p>给下一阶段定一个方向</p>
          <span>体重数字可以选填，也可以专注训练表现</span>
        </div>
      )}
    </section>
  );
}
