import { useState } from "react";
import { Link } from "react-router";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Salad,
  List,
  CalendarDays,
  ArrowUpRight,
} from "lucide-react";

import { businessToday, type Draft } from "./types";
import { statuses } from "../workouts/status";

import { shortDay, weekday, dose, dateRange } from "./schedule";
import { foodStates, formatted } from "./nutrition-types";
import type { components } from "../api.generated";
type Agenda = components["schemas"]["CalendarView"];
type Training = Extract<Agenda["items"][number], { kind: "training" }>;
type Food = Extract<Agenda["items"][number], { kind: "nutrition" }>;

function TrainingDetail({ items }: { items: Training[] }) {
  return (
    <section className="pl-training">
      {items.map((item) => (
        <div key={item.versionId}>
          {item.workouts.map((w) => {
            const actual = item.actual?.find((a) => a.slotId === w.id);
            const sets = w.exercises.flatMap((ex) => ex.sets);
            const load = dose(sets);
            const maxKg = Math.max(1, ...sets.map((set) => set.kg ?? 0));
            return (
              <article key={w.id}>
                <header className="pl-title">
                  <Dumbbell />
                  <h3>{w.title}</h3>
                  <small>
                    {actual
                      ? statuses[actual.status]
                      : item.day > businessToday()
                        ? "待训练"
                        : "尚无实际训练记录"}
                  </small>
                </header>
                <div className="pl-stats">
                  <span>
                    <b>{w.exercises.length}</b> 个动作
                  </span>
                  <span>
                    <b>{sets.length}</b> 组
                  </span>
                  {load.loaded > 0 && (
                    <span title="仅统计同时有重量和次数的组">
                      <b>{formatted(load.kg)}</b> kg 计划容量
                      {load.loaded !== sets.length
                        ? "（" + load.loaded + " 组）"
                        : ""}
                    </span>
                  )}
                </div>
                {w.exercises.map((ex) => (
                  <div className="plan-prescription" key={ex.exerciseOrder}>
                    <div>
                      <b>{ex.name}</b>
                      {ex.instructions && (
                        <details>
                          <summary>动作说明</summary>
                          <small>{ex.instructions}</small>
                        </details>
                      )}
                    </div>
                    <div>
                      {ex.sets.map((set) => (
                        <div key={set.id}>
                          <small>第 {set.setNo} 组</small>
                          <span
                            className="pl-load"
                            data-empty={set.kg == null}
                            aria-hidden
                          >
                            {set.kg != null && (
                              <i
                                style={{ width: (set.kg / maxKg) * 100 + "%" }}
                              />
                            )}
                          </span>
                          <span>
                            {set.kg != null ? set.kg + " kg × " : ""}
                            {set.reps != null
                              ? set.reps + " 次"
                              : set.seconds + " 秒"}
                          </span>
                          <small>休息 {set.restSeconds} 秒</small>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {actual && (
                  <Link to={"/coach/workouts/" + actual.id}>
                    {statuses[actual.status]} · {actual.savedSets}/
                    {actual.plannedSets} 组 · 实际容量 {actual.volumeKg} kg
                  </Link>
                )}
              </article>
            );
          })}
          <Link to={"/coach/plan-versions/" + item.versionId}>
            计划版本与交付时档案 <ArrowUpRight />
          </Link>
        </div>
      ))}
    </section>
  );
}
function NutritionDetail({ items, url }: { items: Food[]; url: string }) {
  return (
    <section className="pl-nutrition">
      {items.map(({ versionId, nutrition, actual }) => (
        <article key={versionId}>
          <header className="pl-title">
            <Salad />
            <h3>餐次安排</h3>
            <small>
              {actual
                ? "已处理 " +
                  actual.recordedMeals +
                  " 餐 · " +
                  (actual.confirmed ? "已确认" : "未确认")
                : "尚无实际饮食记录"}
            </small>
          </header>
          <div className="pl-stats pl-energy">
            <span>
              菜单合计 <b>{formatted(nutrition.planned.energyKcal)}</b> kcal
            </span>
            {nutrition.targets.energyKcal > 0 && (
              <span>
                覆盖目标{" "}
                <b>
                  {formatted(
                    (100 * nutrition.planned.energyKcal) /
                      nutrition.targets.energyKcal,
                  )}
                </b>{" "}
                %
              </span>
            )}
            <span>{nutrition.meals.length} 餐</span>
          </div>
          <div className="nutrition-matrix">
            <div>
              <small>营养素</small>
              <small>菜单 / 目标</small>
              <small>菜单</small>
              <small>目标</small>
              <small>菜单差额</small>
              <small>已摄入</small>
            </div>
            {(["energyKcal", "proteinG", "carbohydrateG", "fatG"] as const).map(
              (k, i) => {
                const t = nutrition.targets[k],
                  p = nutrition.planned[k],
                  a = actual?.total[k];
                const scale = Math.max(t, p, a ?? 0, 1);
                const f = (v: number) => formatted(v);
                const gap = Number(
                  (Math.round(p * 10) / 10 - Math.round(t * 10) / 10).toFixed(
                    1,
                  ),
                );
                return (
                  <div key={k}>
                    <span>
                      {["热量", "蛋白质", "碳水", "脂肪"][i]}{" "}
                      <small>{i ? "g" : "kcal"}</small>
                    </span>
                    <span
                      className="pl-compare"
                      title={
                        t > 0
                          ? "菜单占目标 " + formatted((p / t) * 100) + "%"
                          : "目标为零"
                      }
                    >
                      <i style={{ width: (100 * p) / scale + "%" }} />
                      <em style={{ left: (100 * t) / scale + "%" }} />
                      {a != null && (
                        <b style={{ left: (100 * a) / scale + "%" }} />
                      )}
                    </span>
                    <strong>{f(p)}</strong>
                    <span>{f(t)}</span>
                    <span className="pl-diff">
                      {gap > 0 ? "+" : ""}
                      {f(gap)}
                    </span>
                    <span>{a != null ? f(a) : "—"}</span>
                  </div>
                );
              },
            )}
          </div>
          <div className="pl-legend">
            <span>菜单</span>
            <span>目标</span>
            {actual && <span>已摄入</span>}
            {actual && actual.missingMeals > 0 && (
              <small>缺失 {actual.missingMeals} 餐</small>
            )}
          </div>
          {nutrition.meals.map((meal) => (
            <div key={meal.id} className="plan-meal">
              <b>{meal.name}</b>
              <div>
                {meal.items.map((food) => (
                  <div key={food.id}>
                    {food.name}（{foodStates[food.state]}） {food.grams} g
                    {meal.items.length > 1
                      ? " · " + formatted(food.planned.energyKcal) + " kcal"
                      : ""}
                  </div>
                ))}
                <small>
                  蛋白质 {formatted(meal.planned.proteinG)} g · 碳水{" "}
                  {formatted(meal.planned.carbohydrateG)} g · 脂肪{" "}
                  {formatted(meal.planned.fatG)} g
                </small>
              </div>
              <span>{formatted(meal.planned.energyKcal)} kcal</span>
            </div>
          ))}
          <div className="fn-line">
            <Link to={url}>
              当日饮食记录 <ArrowUpRight />
            </Link>
            <Link to={"/coach/plan-versions/" + versionId}>
              计划版本与交付时档案 <ArrowUpRight />
            </Link>
          </div>
        </article>
      ))}
    </section>
  );
}

type DraftActions = {
  drafts: Draft[];
  adjust: (draft: Draft, day: string) => void;
};
function draftEntries(draft: Draft, date: string) {
  if (draft.publishedVersionId) return [];
  return draft.kind === "training"
    ? (draft.content?.sessions ?? [])
        .filter((w) => w.day === date)
        .map(
          (w) =>
            (w.title || "未命名训练") +
            " · " +
            (w.exercises?.length ?? 0) +
            " 动作 · " +
            (w.exercises ?? []).reduce(
              (sum, ex) => sum + (ex.sets?.length ?? 0),
              0,
            ) +
            " 组",
        )
    : (draft.content?.days ?? [])
        .filter((d) => d.day === date)
        .map((d) => {
          const meals = d.meals ?? [];
          return (
            (d.targets?.energyKcal == null
              ? "热量目标待定"
              : "目标 " + formatted(d.targets.energyKcal) + " kcal") +
            " · " +
            meals.length +
            " 餐" +
            (meals.length
              ? " · " + meals.map((m) => m.name || "未命名餐次").join("、")
              : "")
          );
        });
}

function Day({
  drafts,
  adjust,
  data,
  date,
  today,
  open,
  toggle,
  single,
  url,
}: DraftActions & {
  data: Agenda;
  date: string;
  today: string;
  open: boolean;
  toggle: () => void;
  single: boolean;
  url: string;
}) {
  const items = data.items.filter((d) => d.day === date);
  const training = items.filter((d) => d.kind === "training");
  const meals = items.filter((d) => d.kind === "nutrition");
  const workouts = training.flatMap((t) => t.workouts);
  const logs = data.actualWorkouts?.filter((a) => a.day === date) ?? [];
  const intake = data.actualNutrition?.find((a) => a.day === date);
  const pending = drafts
    .map((draft) => ({ draft, entries: draftEntries(draft, date) }))
    .filter((row) => row.entries.length);
  const empty = !items.length && !logs.length && !intake;
  const showIntake = !!intake && !meals.some((m) => m.actual);
  return (
    <div className="day-entry" id={"schedule-" + date}>
      {!single && (
        <button
          className="plan-day"
          aria-expanded={open}
          onClick={toggle}
          data-today={today === date}
        >
          <span>
            <b>{shortDay(date)}</b> {date === today ? "今天" : weekday(date)}
            {pending.length > 0 && <small className="day-pending">草稿</small>}
          </span>
          <span>
            {workouts.length ? (
              workouts.map((w) => (
                <span className="day-workout" key={w.id}>
                  <strong>{w.title}</strong>
                  <small>
                    {w.exercises.length} 动作 ·{" "}
                    {w.exercises.reduce((n, e) => n + e.sets.length, 0)} 组
                  </small>
                </span>
              ))
            ) : (
              <small>{logs.length ? "仅有训练记录" : "—"}</small>
            )}
          </span>
          <span>
            {meals.length ? (
              meals.map(({ nutrition: n }) => (
                <span className="day-food" key={n.id}>
                  <b>{formatted(n.targets.energyKcal, true)}</b>
                  <span>{formatted(n.targets.proteinG)}</span>
                  <span>{formatted(n.targets.carbohydrateG)}</span>
                  <span>{formatted(n.targets.fatG)}</span>
                  <span>{n.meals.length} 餐</span>
                </span>
              ))
            ) : (
              <small>{intake ? "仅有饮食记录" : "—"}</small>
            )}
          </span>
          <ChevronDown />
        </button>
      )}
      {open && (
        <div className="plan-detail">
          {pending.length > 0 && (
            <section className="draft-preview">
              <header>
                未交付草稿 <small>学员暂不可见</small>
              </header>
              {pending.map(({ draft, entries }) => (
                <button
                  type="button"
                  className="fn-link"
                  key={draft.id}
                  onClick={() => adjust(draft, date)}
                >
                  {draft.kind === "training" ? <Dumbbell /> : <Salad />}
                  <strong>{draft.name}</strong>
                  <span>{entries.join(" / ")}</span>
                  <span>
                    调整{draft.kind === "training" ? "训练" : "营养"}{" "}
                    <ArrowUpRight />
                  </span>
                </button>
              ))}
            </section>
          )}
          {empty ? (
            !pending.length && <small>当天暂无安排或记录。</small>
          ) : (
            <>
              {items.length > 0 && (
                <div>
                  {training.length > 0 ? (
                    <TrainingDetail items={training} />
                  ) : (
                    <small>当天无已交付训练</small>
                  )}
                  {meals.length > 0 ? (
                    <NutritionDetail items={meals} url={url} />
                  ) : (
                    <small>当天无已交付饮食</small>
                  )}
                </div>
              )}
              {(logs.length > 0 || showIntake) && (
                <footer>
                  按实际日期记录
                  {logs.map((a) => (
                    <Link key={a.id} to={"/coach/workouts/" + a.id}>
                      {a.title} · {statuses[a.status]} · {a.savedSets} 组 ·{" "}
                      {a.volumeKg} kg
                    </Link>
                  ))}
                  {showIntake && (
                    <Link to={url}>
                      已摄入 {formatted(intake.total.energyKcal, true)} kcal
                    </Link>
                  )}
                </footer>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

type WeekProps = DraftActions & {
  days: string[];
  day: string;
  today: string;
  week: boolean;
  setWeek: (value: boolean, day?: string) => void;
  inspect: (day: string) => void;
  studentId: string;
  relationshipId: string;
  data: Agenda;
};
export function ScheduleWeek({
  drafts,
  adjust,
  days,
  day,
  today,
  week,
  setWeek,
  inspect,
  studentId,
  relationshipId,
  data,
}: WeekProps) {
  const [open, setOpen] = useState<string[]>([]);
  const index = days.indexOf(day);
  const current = days.slice(index < 7 ? 0 : 7, index < 7 ? 7 : 14);
  const expanded = current.every((d) => open.includes(d));
  return (
    <section id="schedule" className="plan-week" aria-label="一周安排">
      <header className="pl-selector">
        <div className="fn-line">
          <button
            className="fn-link"
            aria-label={week ? "查看前七天" : "前一天"}
            disabled={week ? index < 7 : index <= 0}
            onClick={() =>
              week ? setWeek(true, days[index - 7]) : inspect(days[index - 1])
            }
          >
            <ChevronLeft />
          </button>
          <h2>
            {week ? (
              dateRange(current[0], current[6])
            ) : (
              <>
                {Number(day.slice(5, 7))} 月 {Number(day.slice(-2))} 日{" "}
                <small>
                  {weekday(day)}
                  {day === today ? " · 今天" : ""}
                </small>
              </>
            )}
          </h2>
          <button
            className="fn-link"
            aria-label={week ? "查看后七天" : "后一天"}
            disabled={week ? index >= 7 : index >= 13}
            onClick={() =>
              week ? setWeek(true, days[index + 7]) : inspect(days[index + 1])
            }
          >
            <ChevronRight />
          </button>
        </div>
        <small>北京时间</small>
        <div className="pl-modes">
          {week && (
            <button
              className="fn-link"
              onClick={() => setOpen(expanded ? [] : current)}
            >
              {expanded ? "收起整周详情" : "展开整周详情"}
            </button>
          )}
          <button
            className="fn-link"
            aria-pressed={!week}
            onClick={() => setWeek(false)}
          >
            <CalendarDays />
            当日明细
          </button>
          <button
            className="fn-link"
            aria-pressed={week}
            onClick={() => setWeek(true)}
          >
            <List />
            整周对照
          </button>
        </div>
      </header>
      {week && (
        <div className="plan-day day-key">
          <span>日期</span>
          <span>已交付训练</span>
          <span className="day-food">
            <span>热量目标 (kcal)</span>
            <span>蛋白质 (g)</span>
            <span>碳水 (g)</span>
            <span>脂肪 (g)</span>
            <span>餐次</span>
          </span>
        </div>
      )}
      {(week ? current : [day]).map((date) => (
        <Day
          key={date}
          single={!week}
          {...{ data, date, today, drafts, adjust }}
          open={!week || open.includes(date)}
          toggle={() =>
            setOpen((list) =>
              list.includes(date)
                ? list.filter((d) => d !== date)
                : [...list, date],
            )
          }
          url={`/coach/students/${studentId}/nutrition?day=${date}&relationshipId=${relationshipId}`}
        />
      ))}
    </section>
  );
}
