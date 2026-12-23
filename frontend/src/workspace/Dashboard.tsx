import { useState } from "react";
import { Link, useLoaderData } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ArrowRight,
  Dumbbell,
  Salad,
  Plus,
  Users,
  MessagesSquare,
  ClipboardList,
  ShieldCheck,
  Camera,
  Ruler,
  UserRound,
} from "lucide-react";
import { api, type Identity } from "../api";
import { checked, ErrorNotice } from "../requests";
import { businessToday, addDays } from "../plans/types";
import { useMyProfile } from "../profiles/useMyProfile";
import { CalendarEntry } from "../workouts/CalendarEntry";
import type { components } from "../api.generated";
type Relation = components["schemas"]["RelationshipData"];
export function Dashboard() {
  const me = useLoaderData<Identity>();
  return me.role === "coach" ? (
    <CoachDashboard me={me} />
  ) : me.role === "student" ? (
    <Today me={me} />
  ) : (
    <AdminHome />
  );
}
export function CoachDashboard({ me }: { me: Identity }) {
  const [search, S] = useState("");
  const relations = useQuery({
    queryKey: ["workbench-relationships", me.id],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/relationships", {
          params: { query: { limit: 100 } },
        }),
      ),
  });
  const inbox = useQuery({
    queryKey: ["workbench-inbox", me.id],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/conversations", {
          params: { query: { limit: 50 } },
        }),
      ),
  });
  const rows = relations.data?.items.filter((r) => !r.endedAt) ?? [],
    conversations = inbox.data?.items ?? [];
  return (
    <section className="dashboard">
      <div className="page-title">
        <div>
          <span className="eyebrow">COACH WORKSPACE</span>
          <h1>教练首页</h1>
        </div>
        <Link className="primary-link" to="/coach/invitations">
          <Plus />
          邀请学员
        </Link>
      </div>
      <div className="metric-strip">
        <div>
          <Users />
          <span>指导中</span>
          <strong>{relations.data ? rows.length : "—"}{relations.data?.nextCursor?"+":""}</strong>
        </div>
        <div>
          <MessagesSquare />
          <span>近期未读</span>
          <strong>
            {inbox.data
              ? conversations.reduce((s, c) => s + c.unreadCount, 0)
              : "—"}
          </strong>
        </div>
        <Link to="/coach/templates">
          <ClipboardList />
          <span>私人训练模板</span>
          <ArrowUpRight />
        </Link>
      </div>
      <ErrorNotice error={relations.error} />
      <ErrorNotice error={inbox.error} />
      <div className="dashboard-grid">
        <section className="surface">
          <div className="section-title">
            <h2>我的学员</h2>
            <Link to="/coach/relationships">
              全部
              <ArrowUpRight />
            </Link>
          </div>
          <input
            className="search-box"
            type="search"
            aria-label="搜索学员"
            placeholder="搜索姓名"
            value={search}
            onChange={(e) => S(e.target.value)}
          />
          {relations.isPending && <p role="status">正在加载学员…</p>}
          {relations.data && !rows.length && (
            <div className="empty-state">
              <Users />
              <h3>还没有指导中的学员</h3>
              <Link to="/coach/invitations">
                创建第一个邀请
                <ArrowRight />
              </Link>
            </div>
          )}
          {rows
            .filter((r) => studentName(r).includes(search))
            .map((r) => (
              <StudentRow key={r.id} r={r} />
            ))}
          {rows.length > 0 &&
            !rows.some((r) => studentName(r).includes(search)) && (
              <p>没有匹配的学员。</p>
            )}
          {relations.data?.nextCursor && (
            <Link to="/coach/relationships">查看更多学员</Link>
          )}
        </section>
        <section className="surface">
          <div className="section-title">
            <h2>最近消息</h2>
            <Link to="/coach/messages">
              全部
              <ArrowUpRight />
            </Link>
          </div>
          {inbox.isPending && <p role="status">正在加载消息…</p>}
          {inbox.data && !conversations.length && (
            <div className="empty-state">
              <MessagesSquare />
              <h3>暂时没有消息</h3>
            </div>
          )}
          {conversations.slice(0, 8).map((c) => (
            <Link
              className="activity-row"
              key={c.id}
              to={
                c.workoutLogId
                  ? "/coach/workouts/" + c.workoutLogId
                  : c.mealLogId
                    ? "/coach/meals/" + c.mealLogId
                    : "/coach/conversations/" + c.id
              }
            >
              <span className="avatar-placeholder">
                {c.studentName?.slice(0, 1) || "学"}
              </span>
              <div>
                <strong>{c.studentName || "学员"}</strong>
                <p>{c.lastMessage?.body || c.recordLabel || "新会话"}</p>
              </div>
              {c.unreadCount > 0 && (
                <span className="status-badge">{c.unreadCount}</span>
              )}
              <ArrowUpRight />
            </Link>
          ))}
        </section>
      </div>
    </section>
  );
}
function studentName(r: Relation) {
  return r.studentDisplayName?.trim() || "学员 " + r.studentId.slice(0, 6);
}
function StudentRow({ r }: { r: Relation }) {
  const base = "/coach/students/" + r.studentId,
    qs = "?relationshipId=" + r.id;
  return (
    <article className="student-row">
      <span className="avatar-placeholder">{studentName(r).slice(0, 1)}</span>
      <div>
        <h3>
          <Link to={base + qs}>{studentName(r)}</Link>
        </h3>
        <small>指导中 · {r.startedAt.slice(0, 10)} 加入</small>
      </div>
      <div className="row-shortcuts">
        <Link to={base + "/plans" + qs}>计划</Link>
        <Link to={base + "/calendar" + qs}>执行</Link>
        <Link to={base + "/progress" + qs}>进度</Link>
        <Link aria-label={"查看" + studentName(r)} to={base + "/profile" + qs}>
          <ArrowUpRight />
        </Link>
      </div>
    </article>
  );
}
function Today({ me }: { me: Identity }) {
  const profile = useMyProfile(me);
  const [day, D] = useState(businessToday()),
    today = businessToday();
  const q = useQuery({
    queryKey: ["today", me.id, day],
    queryFn: async () =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          params: { path: { studentId: me.id }, query: { from: day, to: day } },
        }),
      ),
  });
  const calendar = q.data,
    workouts =
      calendar?.items
        .filter((x) => x.kind === "training")
        .flatMap((x) => x.workouts) ?? [];
  const actual = calendar?.actualWorkouts ?? [];
  const nutrition = calendar?.actualNutrition?.find((x) => x.day === day);
  const targets = calendar?.items.find((x) => x.kind === "nutrition")?.nutrition
    .targets;
  return (
    <section className="dashboard today-page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {day.slice(0, 4)} 年 {Number(day.slice(5, 7))} 月
          </span>
          <h1>{day === today ? "学员首页" : day.slice(5)}</h1>
        </div>
        <Link className="icon-link" aria-label="我的档案" to="/student/profile">
          <UserRound />
        </Link>
      </div>
      <div className="day-strip" aria-label="日期选择">
        {Array.from({ length: 7 }, (_, i) => addDays(today, i - 3)).map((d) => (
          <button aria-pressed={day === d} key={d} onClick={() => D(d)}>
            <small>
              {new Date(d + "T12:00:00Z").toLocaleDateString("zh-CN", {
                weekday: "short",
                timeZone: "Asia/Shanghai",
              })}
            </small>
            <strong>{Number(d.slice(8))}</strong>
          </button>
        ))}
      </div>
      {profile.data && (
        <Link
          className="profile-prompt"
          aria-label={profile.data.revision ? "继续填写档案" : "开始填写档案"}
          to="/student/profile"
        >
          <span>{profile.data.revision ? "继续填写档案" : "开始填写档案"}</span>
          <strong>{profile.data.completion.percent}%</strong>
          <ArrowRight />
        </Link>
      )}
      <ErrorNotice error={q.error} />
      {q.isPending && <p role="status">正在加载今天的安排…</p>}
      <div className="today-columns">
        <section>
          <div className="section-title">
            <h2>今日训练</h2>
            <Link to="/student/calendar">
              我的计划
              <ArrowUpRight />
            </Link>
          </div>
          {workouts.map((w) => {
            const rec = calendar?.items
              .filter((x) => x.kind === "training")
              .flatMap((x) => x.actual ?? [])
              .find((a) => a.slotId === w.id);
            return (
              <article className="training-card" key={w.id}>
                <span className="status-badge">
                  {rec
                    ? rec.status === "in_progress"
                      ? "进行中"
                      : "已记录"
                    : "待开始"}
                </span>
                <h2>{w.title}</h2>
                <p>
                  {w.exercises.length} 个动作 ·{" "}
                  {w.exercises.reduce((s, e) => s + e.sets.length, 0)} 组
                </p>
                <CalendarEntry compact slotId={w.id} day={day} actual={rec} />
              </article>
            );
          })}
          {calendar && !workouts.length && (
            <div className="surface rest-day">
              <Dumbbell />
              <h3>今天没有训练安排</h3>
              <Link to={"/student/workouts/new?day=" + day}>
                记录自主训练
                <Plus />
              </Link>
            </div>
          )}
          {actual
            .filter(
              (a) =>
                !calendar?.items
                  .filter((x) => x.kind === "training")
                  .flatMap((x) => x.actual ?? [])
                  .some((r) => r.id === a.id),
            )
            .map((a) => (
              <Link
                className="activity-row surface"
                key={a.id}
                to={"/student/workouts/" + a.id}
              >
                <Dumbbell />
                <div>
                  <strong>{a.title}</strong>
                  <p>
                    {a.savedSets} 组 · {a.volumeKg} kg
                  </p>
                </div>
                <ArrowUpRight />
              </Link>
            ))}
        </section>
        <section className="surface">
          <div className="section-title">
            <h2>今日饮食</h2>
            <Link to={"/student/nutrition?day=" + day}>
              记一餐
              <Plus />
            </Link>
          </div>
          <div className="energy-total">
            <strong>{nutrition?.total.energyKcal ?? "—"}</strong>
            <span> / {targets?.energyKcal ?? "—"} kcal</span>
          </div>
          <div className="nutrient-grid">
            {[
              ["蛋白质", "proteinG"],
              ["碳水", "carbohydrateG"],
              ["脂肪", "fatG"],
            ].map(([name, key]) => (
              <div key={key}>
                <span>{name}</span>
                <strong>
                  {nutrition?.total[key as keyof typeof nutrition.total] ?? "—"}{" "}
                  <small>
                    / {targets?.[key as keyof typeof targets] ?? "—"} g
                  </small>
                </strong>
              </div>
            ))}
          </div>
          <Link className="meal-shortcut" to={"/student/nutrition?day=" + day}>
            <Salad />
            <strong>饮食日记</strong>
            <ArrowRight />
          </Link>
        </section>
      </div>
      <div className="section-title">
        <h2>记录与进度</h2>
        <Link to="/student/progress">
          全部
          <ArrowUpRight />
        </Link>
      </div>
      <div className="quick-grid">
        <Link to="/student/body">
          <Ruler />
          身体测量
        </Link>
        <Link to="/student/photos">
          <Camera />
          进度照片
        </Link>
        <Link to="/student/record">
          <Plus />
          快速记录
        </Link>
      </div>
    </section>
  );
}
export function QuickRecord() {
  return (
    <section className="dashboard">
      <h1>快速记录</h1>
      <div className="quick-grid">
        {[
          ["自主训练", "/student/workouts/new", Dumbbell],
          ["记一餐", "/student/nutrition", Salad],
          ["身体测量", "/student/body", Ruler],
          ["进度照片", "/student/photos", Camera],
        ].map(([n, to, Icon]) => {
          const I = Icon as typeof Plus;
          return (
            <Link key={String(to)} to={String(to)}>
              <I />
              {String(n)}
              <ArrowUpRight />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
export function MySpace() {
  return (
    <section className="dashboard">
      <div className="page-title">
        <div>
          <span className="eyebrow">MY SPACE</span>
          <h1>我的</h1>
        </div>
        <UserRound />
      </div>
      <div className="settings-list">
        {[
          ["个人档案", "/student/profile"],
          ["我的教练", "/student/relationships"],
          ["身体数据与阶段目标", "/student/body"],
          ["进度照片与分享", "/student/photos"],
          ["关系通知", "/student/notifications"],
          ["账号与安全", "/password"],
        ].map(([n, to]) => (
          <Link key={to} to={to}>
            <strong>{n}</strong>
            <ArrowUpRight />
          </Link>
        ))}
      </div>
    </section>
  );
}
function AdminHome() {
  return (
    <section className="dashboard">
      <div className="page-title">
        <div>
          <span className="eyebrow">ADMINISTRATION</span>
          <h1>管理员首页</h1>
        </div>
        <ShieldCheck />
      </div>
      <div className="quick-grid">
        {[
          ["账号管理", "/admin/accounts", Users],
          ["指导关系", "/admin/relationships", Users],
          ["公共动作与食物", "/admin/library", ClipboardList],
        ].map(([n, to, I]) => {
          const Icon = I as typeof Users;
          return (
            <Link
              aria-label={"打开" + String(n)}
              to={String(to)}
              key={String(to)}
            >
              <Icon />
              {String(n)}
              <ArrowUpRight />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
