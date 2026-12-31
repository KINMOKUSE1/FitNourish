import { Initial, NameSearch, InviteLink } from "./Studio";
import { useState } from "react";
import { useQuery, useQueries, useInfiniteQuery } from "@tanstack/react-query";
import type { DeskFilters } from "./Frame";
import { Link, useLoaderData, useOutletContext } from "react-router";
import {
  ArrowUpRight,
  ArrowRight,
  ChartNoAxesCombined,
  CalendarDays,
  ChevronRight,
  Dumbbell,
  MessageCircle,
  TableProperties,
  Salad,
  UsersRound,
  Scale,
  MessagesSquare,
  NotebookTabs,
  Apple,
} from "lucide-react";
import { api, type Identity } from "./api";
import { checked, ErrorNotice } from "./requests";
import { addDays, businessToday, weekStart } from "./plans/types";
import { profileQuery } from "./private-queries";
import { progressQuery } from "./progress/queries";
import { inboxQuery } from "./messages/queries";
import { conversationDestination } from "./messages/links";
import { nutritionDayQuery } from "./meals/queries";
import { CalendarEntry } from "./workouts/CalendarEntry";
import { ProfileSummary } from "./Profiles";
import { Fuel, Week } from "./Pulse";
import { useMyProfile } from "./profiles/useMyProfile";

function dateLabel(day: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Shanghai",
  }).format(new Date(day));
}
export function StudentDay() {
  const me = useLoaderData<Identity>();
  const today = businessToday();
  const [chosen, setDay] = useState<string>();
  const day = chosen && weekStart(chosen) === weekStart(today) ? chosen : today;
  const from = weekStart(today),
    to = addDays(from, 6);
  const profile = useMyProfile(me);
  const calendar = useQuery({
    queryKey: ["calendar", me.id, me.id, undefined, from, to],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/students/{studentId}/calendar", {
          signal,
          params: { path: { studentId: me.id }, query: { from, to } },
        }),
      ),
  });
  const nutrition = useQuery(nutritionDayQuery(me.id, me.id, day));
  const plan = calendar.error ? undefined : calendar.data;
  const workouts =
    plan?.items.flatMap((d) =>
      d.day === day && d.kind === "training"
        ? d.workouts.map((w) => ({
            ...w,
            actual: d.actual?.find((a) => a.slotId === w.id),
          }))
        : [],
    ) ?? [];
  const independent =
    plan?.actualWorkouts?.filter(
      (w) => w.day === day && !workouts.some((x) => x.actual?.id === w.id),
    ) ?? [];
  const name = !profile.error && profile.data?.basic?.displayName;
  const mealPath = "/student/nutrition?day=" + day;
  return (
    <div className="today">
      <div className="line day-title">
        <div>
          <small>{dateLabel(day)}</small>
          <h1 aria-label="学员首页">
            {day === today
              ? name
                ? name + "的今天"
                : "今天的安排"
              : day < today
                ? "回看这一天"
                : "接下来的安排"}
          </h1>
        </div>
        <Link className="icon" aria-label="查看完整周历" to="/student/calendar">
          <CalendarDays />
        </Link>
      </div>
      <Week
        from={from}
        selected={day}
        onDay={(d) => setDay(d === today ? undefined : d)}
        data={plan}
      />
      <div className="daily-grid">
        <div>
          <ErrorNotice error={calendar.error} />
          {calendar.isPending && <p>正在载入安排…</p>}
          {workouts.map((w) => (
            <section className="summit" key={w.id}>
              <small>
                <Dumbbell />
                {day === today ? "今日训练" : "训练安排"}
              </small>
              <h2>{w.title}</h2>
              <div>
                {w.exercises.length} 个动作 ·{" "}
                {w.exercises.reduce((sum, e) => sum + e.sets.length, 0)} 组
              </div>
              <details className="exercise-preview">
                <summary>{w.exercises.map((e) => e.name).join(" · ")} </summary>
                {w.exercises.map((e) => (
                  <div key={e.exerciseOrder}>
                    <b>{e.name}</b>
                    {e.sets.map((t) => (
                      <div className="line" key={t.id}>
                        <span>第 {t.setNo} 组</span>
                        <span>
                          {t.kg != null ? t.kg + " kg × " : ""}
                          {t.reps != null ? t.reps + " 次" : t.seconds + " 秒"}
                        </span>
                        <small>休息 {t.restSeconds} 秒</small>
                      </div>
                    ))}
                  </div>
                ))}
              </details>
              <CalendarEntry
                compact
                slotId={w.id}
                actual={w.actual}
                day={day}
              />
            </section>
          ))}
          {plan && !workouts.length && (
            <section className="summit">
              <small>
                <Dumbbell />
                训练
              </small>
              <h2>没有计划训练</h2>
              <Link className="cta" to="/student/workouts/new">
                自主训练
                <ArrowRight />
              </Link>
            </section>
          )}
          {independent.map((w) => (
            <Link
              key={w.id}
              className="panel line"
              to={"/student/workouts/" + w.id}
            >
              {w.title} · 已记录 {w.savedSets} 组<ChevronRight />
            </Link>
          ))}
        </div>
        <div>
          <ErrorNotice error={nutrition.error} />
          {!nutrition.error && nutrition.data && (
            <>
              <Fuel data={nutrition.data} href={mealPath} />
              {nutrition.data.plannedMeals.length > 0 && (
                <div className="meal-strip">
                  {nutrition.data.plannedMeals.map((m) => (
                    <Link key={m.slot.id} to={mealPath + "#slot-" + m.slot.id}>
                      <b>{m.slot.name}</b>
                      <span>
                        {m.record
                          ? Math.round(m.record.actual.energyKcal) + " kcal"
                          : m.slot.items.map((v) => v.name).join("、")}
                      </span>
                      <small>
                        {m.record
                          ? m.record.status === "not_eaten"
                            ? "未进食"
                            : "已记录"
                          : "待记录"}
                      </small>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="shortcuts">
        <Link to="/student/workouts">
          <Dumbbell />
          训练记录
        </Link>
        <Link to="/student/body#measure">
          <Scale />
          记测量
        </Link>
        <Link aria-label="进度比较" to="/student/progress">
          <ChartNoAxesCombined />
          看进度
        </Link>
      </div>
      <div className="panel setup">
        <h2>我的档案</h2>
        <ProfileSummary />
      </div>
    </div>
  );
}
function ratio(done: number, total: number) {
  return (
    <div className="fn-ratio">
      {total ? (
        <>
          {total <= 8 ? (
            <div aria-hidden>
              {Array.from({ length: total }, (_, i) => (
                <i key={i} className={i < done ? "filled" : ""} />
              ))}
            </div>
          ) : (
            <div className="fn-continuous" aria-hidden>
              <i
                className="filled"
                style={{ width: (done / total) * 100 + "%" }}
              />
            </div>
          )}
          <b>
            {done}
            <span> / {total}</span>
          </b>
        </>
      ) : (
        <span>无安排</span>
      )}
    </div>
  );
}
export function CoachDesk() {
  const me = useLoaderData<Identity>();
  const {
    perspective,
    setPerspective,
    inspect,
    setInspect,
    cursor,
    setCursor,
    search,
    setSearch,
    focus,
    setFocus,
  } = useOutletContext<DeskFilters>();
  const relations = useQuery({
    queryKey: ["desk", me.id, cursor],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/relationships", {
          signal,
          params: { query: { cursor, limit: 12 } },
        }),
      ),
  });
  const active = relations.error
    ? []
    : (relations.data?.items.filter((x) => !x.endedAt) ?? []);
  const people = useQueries({
    queries: active.map((r) => profileQuery(me.id, r.studentId, r.id)),
  });
  const results = useQueries({
    queries: active.map((r) => progressQuery(me.id, r.studentId, 7, r.id)),
  });
  const inbox = useInfiniteQuery({
    ...inboxQuery(me.id),
    refetchInterval: 30000,
  });
  const rows = inbox.error
    ? []
    : (inbox.data?.pages.flatMap((p) => p.items) ?? []);
  const learners = active.map((r, i) => {
    const info = people[i],
      result = results[i],
      failed = info.error || result.error;
    const profile = failed ? undefined : info.data;
    const recent = failed ? undefined : result.data;
    const plan = recent?.training.ended.plan,
      food = recent?.nutrition.ended.recordCompleteness;
    const shortTraining = plan && plan.scheduled > plan.completed;
    const shortFood = food && food.scheduledDays > food.completeDays;
    const name =
      profile?.basic?.displayName || "学员 " + r.studentId.slice(0, 5);
    const path = (tab: string) =>
      "/coach/students/" + r.studentId + "/" + tab + "?relationshipId=" + r.id;
    const feedback = rows.find(
      (row) =>
        row.relationshipId === r.id &&
        row.kind === "feedback" &&
        row.unreadCount,
    );
    const reasons = plan
      ? [
          plan.missed && "漏练 " + plan.missed + " 次",
          plan.unfinished && "未结束 " + plan.unfinished + " 次",
          plan.partial && "部分完成 " + plan.partial + " 次",
          plan.skipped && "跳过 " + plan.skipped + " 次",
          food &&
            shortFood &&
            "饮食缺 " + (food.scheduledDays - food.completeDays) + " 天",
        ].filter(Boolean)
      : [];
    return {
      feedback,
      reasons,
      id: r.id,
      name,
      path,
      plan,
      food,
      shortTraining,
      shortFood,
      recent,
      today: recent?.training.today.plan,
      intake: recent?.nutrition.today,
      failed,
    };
  });
  const matches = learners.filter((x) =>
    x.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const visible = matches.filter(
    (x) =>
      focus === "all" ||
      (focus === "training"
        ? x.shortTraining
        : focus === "feedback"
          ? x.feedback
          : x.shortFood),
  );
  const loading =
    relations.isPending ||
    results.some((r) => r.isPending) ||
    people.some((p) => p.isPending);
  const sorted = loading
    ? visible
    : visible.sort((a, b) => {
        if (focus === "training" && a.plan && b.plan)
          return (
            (a.plan.completionRate ?? 101) - (b.plan.completionRate ?? 101)
          );
        if (focus === "food" && a.food && b.food)
          return (a.food.rate ?? 101) - (b.food.rate ?? 101);
        return (
          Number(!!b.feedback) - Number(!!a.feedback) ||
          (b.plan?.missed ?? 0) - (a.plan?.missed ?? 0) ||
          b.reasons.length - a.reasons.length
        );
      });
  const scheduled = results.filter(
    (r) => !r.error && r.data?.training.today.plan.scheduled,
  ).length;
  const nutrition = results.filter(
    (r) => !r.error && r.data?.nutrition.today.targets,
  ).length;
  const busy =
    relations.isPending ||
    results.some((x) => x.isPending || x.error) ||
    relations.error;
  const days =
    sorted.find((s) => s.recent)?.recent?.training.daily.map((d) => d.day) ??
    [];
  const conversations = rows.flatMap((r) => {
    const learner = sorted.find((l) => l.id === r.relationshipId);
    return learner && r.lastMessage ? [{ r, learner }] : [];
  });
  const candidates =
    perspective === "inbox" ? conversations.map((c) => c.learner) : sorted;
  const selected =
    candidates.find((x) => x.id === inspect) ??
    (loading ? undefined : candidates[0]);
  const clear = () => {
    setSearch("");
    setFocus("all");
  };
  const scope = cursor || relations.data?.nextCursor ? "本页" : "";
  return (
    <div className="fn-page fn-desk">
      <header className="fn-heading">
        <div>
          <h1 aria-label="教练首页">学员跟进</h1>
          <div className="fn-situation">
            <span>
              <UsersRound />
              {scope}指导中{" "}
              <b>
                {relations.isPending || relations.error ? "—" : active.length}
              </b>{" "}
              人
            </span>
            <span>
              <Dumbbell />
              今日训练 <b>{busy ? "—" : scheduled}</b> 人
            </span>
            <span>
              <Salad />
              饮食安排 <b>{busy ? "—" : nutrition}</b> 人
            </span>
          </div>
        </div>
        <InviteLink />
      </header>
      <div className="fn-workspace" aria-busy={loading}>
        <section className="fn-panel fn-list">
          <div className="fn-tools">
            <nav className="fn-views" aria-label="工作台视图">
              {(["list", "week", "inbox"] as const).map((value, i) => (
                <button
                  key={value}
                  aria-pressed={perspective === value}
                  onClick={() => setPerspective(value)}
                >
                  {
                    [<TableProperties />, <CalendarDays />, <MessagesSquare />][
                      i
                    ]
                  }
                  {["执行对照", "七日分布", "对话跟进"][i]}
                </button>
              ))}
            </nav>
            <NameSearch
              value={search}
              onChange={setSearch}
              placeholder={scope + "搜索学员"}
            />
          </div>
          <div className="filters fn-tabs">
            <button
              aria-pressed={focus === "all"}
              onClick={() => setFocus("all")}
            >
              {scope}全部 · {matches.length}
            </button>
            <button
              aria-pressed={focus === "training"}
              onClick={() => setFocus("training")}
            >
              训练有缺口 · {matches.filter((x) => x.shortTraining).length}
            </button>
            <button
              aria-pressed={focus === "food"}
              onClick={() => setFocus("food")}
            >
              饮食记录不齐 · {matches.filter((x) => x.shortFood).length}
            </button>
            <button
              aria-pressed={focus === "feedback"}
              onClick={() => setFocus("feedback")}
            >
              未读反馈 · {matches.filter((x) => x.feedback).length}
            </button>
            {days.length > 1 && perspective === "list" && (
              <span>
                {days[0].slice(5)} – {days[days.length - 2].slice(5)}
              </span>
            )}
          </div>
          {(search || focus !== "all") && (
            <div className="filter-result">
              {scope}符合条件 {visible.length} 人
              {focus === "feedback" ? " · 仅计已加载的反馈会话" : ""}{" "}
              <button className="quiet" onClick={clear}>
                清空筛选
              </button>
            </div>
          )}
          <ErrorNotice error={relations.error} />
          {perspective === "week" ? (
            <div className="matrix-wrap" hidden={!sorted.length}>
              <div className="matrix">
                <div className="day-row dates">
                  <small>学员 / 近 7 日</small>
                  {days.map((day) => (
                    <small key={day}>{day.slice(5).replace("-", "/")}</small>
                  ))}
                </div>
                {sorted.map((learner) => (
                  <button
                    key={learner.id}
                    className="day-row"
                    aria-pressed={selected === learner}
                    onClick={() => {
                      setInspect(learner.id);
                    }}
                  >
                    <b>{learner.name}</b>
                    {learner.recent ? (
                      learner.recent.training.daily.map((d, i) => {
                        const n =
                          learner.recent!.nutrition.daily[i].completeness;
                        return (
                          <span key={d.day}>
                            <i
                              data-state={
                                !d.plan.scheduled
                                  ? "none"
                                  : d.plan.completed === d.plan.scheduled
                                    ? "done"
                                    : d.day === businessToday()
                                      ? "today"
                                      : d.plan.partial || d.plan.completed
                                        ? "part"
                                        : "gap"
                              }
                            >
                              {!d.plan.scheduled
                                ? "—"
                                : d.plan.completed === d.plan.scheduled
                                  ? "✓ " +
                                    d.plan.completed +
                                    "/" +
                                    d.plan.scheduled
                                  : [
                                      d.plan.missed && "漏练",
                                      d.plan.skipped && "跳过",
                                      d.plan.partial && "部分",
                                      d.plan.unfinished && "未结束",
                                    ]
                                      .filter(Boolean)
                                      .join("·") ||
                                    d.plan.completed + "/" + d.plan.scheduled}
                            </i>
                            <i
                              data-state={
                                n === "no_plan"
                                  ? "none"
                                  : n === "complete"
                                    ? "done"
                                    : n === "missing"
                                      ? d.day === businessToday()
                                        ? "today"
                                        : "gap"
                                      : "part"
                              }
                            >
                              {
                                {
                                  no_plan: "—",
                                  complete: "齐",
                                  partial: "部分",
                                  missing: "未记",
                                  unconfirmed: "待确认",
                                }[n]
                              }
                            </i>
                          </span>
                        );
                      })
                    ) : (
                      <small>{learner.failed ? "暂不可见" : "载入中"}</small>
                    )}
                  </button>
                ))}
              </div>
              <p className="hint">
                上排训练，下排饮食。横线表示无安排，今天单列。选择学员查看详情。
              </p>
            </div>
          ) : perspective === "inbox" ? (
            <div className="follow">
              <ErrorNotice error={inbox.error} />
              <p className="hint">
                仅展示当前筛选学员的已加载会话，按最近消息排列。
              </p>
              {conversations.map(({ r, learner }) => (
                <article key={r.id} data-active={learner === selected}>
                  <button
                    onClick={() => {
                      setInspect(learner.id);
                    }}
                  >
                    <small>
                      {r.kind === "private"
                        ? "私聊"
                        : r.workoutLogId
                          ? "训练反馈"
                          : "饮食反馈"}
                      {r.unreadCount ? " · " + r.unreadCount + " 未读" : ""}
                    </small>
                    <b>{learner.name}</b>
                    <span>{r.lastMessage?.body}</span>
                  </button>
                  <Link to={conversationDestination("coach", r)}>
                    打开 <ArrowUpRight />
                  </Link>
                </article>
              ))}
              {!conversations.length && !inbox.isPending && !inbox.error && (
                <p>已加载的会话中没有匹配项。</p>
              )}
              {inbox.hasNextPage && (
                <button
                  className="secondary"
                  disabled={inbox.isFetchingNextPage}
                  onClick={() => void inbox.fetchNextPage()}
                >
                  加载更早对话
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="fn-row fn-th">
                <span>学员</span>
                <span>训练完成 / 次</span>
                <span>饮食齐全 / 天</span>
                <span>执行情况</span>
                <span>反馈</span>
                <span />
              </div>
              {sorted.map((x) => (
                <div
                  className="fn-row"
                  key={x.id}
                  data-active={x === selected}
                  onClick={() => setInspect(x.id)}
                >
                  <Link className="fn-name" to={x.path("profile")}>
                    <Initial name={x.name} />
                    <b>{x.name}</b>
                  </Link>
                  {x.plan && x.food ? (
                    <>
                      <Link
                        to={x.path("progress")}
                        aria-label={x.name + "训练进度"}
                      >
                        {ratio(x.plan.completed, x.plan.scheduled)}
                      </Link>
                      <Link
                        className="fn-meal-ratio"
                        to={x.path("progress")}
                        aria-label={x.name + "饮食进度"}
                      >
                        {ratio(x.food.completeDays, x.food.scheduledDays)}
                      </Link>
                      <div className="fn-reasons">
                        {x.reasons.length
                          ? x.reasons.map((reason) => (
                              <span key={String(reason)}>{reason}</span>
                            ))
                          : !x.plan.scheduled && !x.food.scheduledDays
                            ? "无历史安排"
                            : "已按计划执行"}
                      </div>
                      {x.feedback ? (
                        <Link
                          className="fn-feedback"
                          aria-label={
                            (x.feedback.workoutLogId ? "训练" : "饮食") +
                            "反馈 · " +
                            x.feedback.unreadCount +
                            " 未读"
                          }
                          to={conversationDestination("coach", x.feedback)}
                        >
                          <MessageCircle />
                          {x.feedback.unreadCount}
                        </Link>
                      ) : (
                        <span className="fn-muted">—</span>
                      )}
                    </>
                  ) : (
                    <span className="pending">
                      {x.failed ? "暂时无法查看" : "读取中…"}
                    </span>
                  )}
                  <button
                    title="查看概况"
                    aria-label={"查看" + x.name + "概况"}
                    className="icon"
                    aria-pressed={selected === x}
                    onClick={() => {
                      setInspect(x.id);
                    }}
                  >
                    <ChevronRight />
                  </button>
                </div>
              ))}
            </>
          )}
          {!relations.error &&
            !relations.isPending &&
            !people.some((p) => p.isPending) &&
            !results.some((r) => r.isPending) &&
            !visible.length && (
              <p className="empty">
                {active.length
                  ? "没有符合条件的学员"
                  : scope
                    ? "本页没有指导中的学员"
                    : "邀请学员加入后，就能在这里比较执行情况。"}
              </p>
            )}
          <div className="line pagination">
            {cursor && (
              <button onClick={() => setCursor(undefined)}>回到第一页</button>
            )}
            {relations.data?.nextCursor && (
              <button
                onClick={() =>
                  setCursor(relations.data?.nextCursor ?? undefined)
                }
              >
                下一页
              </button>
            )}
            <Link to="/coach/relationships">
              管理学员
              <ArrowRight />
            </Link>
          </div>
        </section>
        <aside className="brief">
          {loading && !selected && (
            <div className="fn-panel fn-empty" role="status">
              正在汇总学员执行情况…
            </div>
          )}

          {selected && (
            <section className="inspection fn-panel">
              <header className="fn-heading">
                <div className="fn-line">
                  <Initial name={selected.name} />
                  <div>
                    <h2>{selected.name}</h2>
                    <small>
                      今日训练{" "}
                      {selected.today
                        ? selected.today.completed +
                          " / " +
                          selected.today.scheduled +
                          " 次"
                        : "—"}
                    </small>
                  </div>
                </div>
                <Link to={selected.path("profile")}>
                  档案 <ArrowUpRight />
                </Link>
              </header>
              <div className="fn-shortcuts">
                <Link to={selected.path("plans")}>
                  <NotebookTabs />
                  制定计划
                </Link>
                <Link to={selected.path("workouts")}>
                  <Dumbbell />
                  训练记录
                </Link>
                <Link to={selected.path("nutrition")}>
                  <Salad />
                  饮食明细
                </Link>
              </div>
              {rows
                .filter(
                  (r) =>
                    r.relationshipId === selected.id &&
                    r.lastMessage &&
                    perspective !== "inbox",
                )
                .slice(0, 1)
                .map((r) => (
                  <Link
                    key={r.id}
                    className="fn-excerpt"
                    to={conversationDestination("coach", r)}
                  >
                    <small>
                      最近对话 <ArrowUpRight />
                    </small>
                    <p>{r.lastMessage?.body}</p>
                  </Link>
                ))}

              {selected.recent && (
                <>
                  <div className="line">
                    <h3>近 7 日</h3>
                    <Link to={selected.path("progress")}>
                      分析 <ArrowUpRight />
                    </Link>
                  </div>
                  <div className="fn-strip">
                    <div>
                      <small>日期</small>
                      <span>训练</span>
                      <span>饮食</span>
                    </div>
                    {selected.recent.training.daily.map((t, i) => {
                      const n =
                        selected.recent!.nutrition.daily[i].completeness;
                      const label = {
                        no_plan: "无安排",
                        complete: "齐全",
                        partial: "部分",
                        missing: "未记",
                        unconfirmed: "待确认",
                      }[n];
                      return (
                        <div key={t.day}>
                          <small>{t.day.slice(-2)}</small>
                          <span
                            data-mark={
                              !t.plan.scheduled
                                ? "empty"
                                : t.plan.completed === t.plan.scheduled
                                  ? "done"
                                  : t.day === businessToday()
                                    ? "today"
                                    : "gap"
                            }
                            title={t.plan.completed + "/" + t.plan.scheduled}
                          >
                            {!t.plan.scheduled
                              ? "·"
                              : t.plan.completed === t.plan.scheduled
                                ? "✓"
                                : t.plan.completed + "/" + t.plan.scheduled}
                          </span>
                          <span
                            data-mark={
                              n === "no_plan"
                                ? "empty"
                                : n === "complete"
                                  ? "done"
                                  : t.day === businessToday()
                                    ? "today"
                                    : "gap"
                            }
                            title={label}
                          >
                            {n === "no_plan"
                              ? "·"
                              : n === "complete"
                                ? "✓"
                                : n === "unconfirmed"
                                  ? "待"
                                  : label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <h3>
                    今日营养{" "}
                    <small>
                      {selected.intake?.actual
                        ? "已记 / 目标"
                        : selected.intake?.targets
                          ? "目标 · 暂无记录"
                          : "暂无安排"}
                    </small>
                  </h3>
                  {(
                    ["energyKcal", "proteinG", "carbohydrateG", "fatG"] as const
                  ).map((k, i) => (
                    <div
                      className="fn-intake"
                      key={k}
                      data-empty={!selected.intake?.actual}
                    >
                      <span>{["热量", "蛋白质", "碳水", "脂肪"][i]}</span>
                      <div className="fn-meter">
                        {selected.intake?.actual &&
                          !!selected.intake?.targets?.[k] && (
                            <i
                              style={{
                                width:
                                  Math.min(
                                    100,
                                    (selected.intake.actual[k] * 100) /
                                      selected.intake.targets[k],
                                  ) + "%",
                              }}
                            />
                          )}
                      </div>
                      <span>
                        <b>
                          {selected.intake?.actual
                            ? selected.intake.actual[k].toLocaleString(
                                "zh-CN",
                                { maximumFractionDigits: i ? 1 : 0 },
                              )
                            : ""}
                        </b>
                        {selected.intake?.actual ? " / " : ""}
                        {selected.intake?.targets?.[k]?.toLocaleString(
                          "zh-CN",
                        ) ?? "—"}{" "}
                        {i ? "g" : "kcal"}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </section>
          )}
          {perspective !== "inbox" && selected && (
            <section className="fn-panel fn-activity">
              <div className="line">
                <h2>
                  <MessageCircle />
                  近期消息
                </h2>
                <Link to="/coach/messages">
                  全部
                  <ArrowUpRight />
                </Link>
              </div>
              <ErrorNotice error={inbox.error} />
              {rows
                .filter(
                  (r) =>
                    r.lastMessage &&
                    r.relationshipId !== selected?.id &&
                    visible.some((v) => v.id === r.relationshipId),
                )
                .slice(0, 5)
                .map((r) => (
                  <Link key={r.id} to={conversationDestination("coach", r)}>
                    <div className="line">
                      <b>{r.studentName}</b>
                      <small>
                        {r.kind === "private"
                          ? "私聊"
                          : r.workoutLogId
                            ? "训练反馈"
                            : "饮食反馈"}
                      </small>
                      {r.unreadCount > 0 && <em>{r.unreadCount}</em>}
                    </div>
                    <p>{r.lastMessage?.body}</p>
                  </Link>
                ))}
              {!inbox.error &&
                !inbox.isPending &&
                !rows.some(
                  (r) => r.lastMessage && r.relationshipId !== selected?.id,
                ) && <p className="empty">暂无其他近期消息。</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
export function AdminDesk() {
  return (
    <div className="desk">
      <h1>管理员首页</h1>
      <section className="overview">
        <small>FITNOURISH / 平台管理</small>
        <h2>账号与公共资源</h2>
        <p>仅管理账号、指导关系摘要及公共库。学员私人记录不对管理员开放。</p>
      </section>
      <div className="admin-grid">
        {[
          [
            "accounts",
            "用户账号",
            "查询角色、管理状态与临时密码",
            <UsersRound />,
          ],
          [
            "relationships",
            "指导关系",
            "查看绑定状态与起止时间",
            <NotebookTabs />,
          ],
          [
            "library/exercises",
            "训练动作",
            "维护器械、计量方式和动作说明",
            <Dumbbell />,
          ],
          [
            "library/foods",
            "食物条目",
            "维护生熟状态和每百克营养值",
            <Apple />,
          ],
        ].map(([route, label, desc, icon]) => (
          <Link key={String(route)} className="panel" to={"/admin/" + route}>
            {icon}
            <h2>
              {label}
              <ArrowUpRight />
            </h2>
            <p>{desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
