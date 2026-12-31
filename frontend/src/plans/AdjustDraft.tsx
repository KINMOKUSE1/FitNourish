import { useState, useRef, useEffect } from "react";
import { Link, useBeforeUnload, useBlocker, useLoaderData } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  X,
  Check,
  ChevronRight,
} from "lucide-react";
import { api, type Identity } from "../api";
import { checked, ErrorNotice, isAccessFailure } from "../requests";
import {
  addDays,
  businessToday,
  normalizePlan,
  type Draft,
  type Version,
} from "./types";
import {
  firstAvailable,
  moveDates,
  distance,
  overlapWith,
  shortDay,
  dateRange,
  weekday,
} from "./schedule";
import { formatted, nutrientLabels } from "./nutrition-types";
const setFields = {
  kg: { label: "重量 kg", max: 1000 },
  reps: { label: "次数", max: 1000 },
  seconds: { label: "时长 s", max: 86400 },
  restSeconds: { label: "休息 s", max: 3600 },
} as const;
function fieldsFor(kind?: string) {
  return (Object.keys(setFields) as (keyof typeof setFields)[]).filter(
    (key) => {
      if (!kind || key === "restSeconds") return true;
      if (key === "kg") return kind === "weighted_reps";
      return key === "seconds" ? kind === "timed" : kind !== "timed";
    },
  );
}
type Props = {
  draft: Draft;
  versions: Version[];
  initial?: string;
  partial: boolean;
  close: () => void;
  saved: (draft: Draft) => void;
  refresh: () => void;
};
const number = (value: string) => (value === "" ? null : Number(value));
export function AdjustDraft({
  draft,
  versions,
  partial,
  initial,
  close,
  saved,
  refresh,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const me = useLoaderData<Identity>(),
    cache = useQueryClient();
  const [base] = useState(draft);
  const [original] = useState(() => normalizePlan(base));
  const [plan, update] = useState(original);
  const [start, setStart] = useState(base.startsOn ?? ""),
    [end, setEnd] = useState(base.endsOn ?? "");
  const [name, setName] = useState(base.name);
  const [index, select] = useState(() =>
    Math.max(
      0,
      ("sessions" in original ? original.sessions : original.days).findIndex(
        (e) => e.day === initial,
      ),
    ),
  );
  const [error, fail] = useState<unknown>(),
    [busy, setBusy] = useState(false);
  const stale = base.revision !== draft.revision || !!draft.publishedVersionId;
  const dirty =
    name !== base.name ||
    start !== (base.startsOn ?? "") ||
    end !== (base.endsOn ?? "") ||
    JSON.stringify(original) !== JSON.stringify(plan);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useBeforeUnload((e) => {
    if (dirty) e.preventDefault();
  });
  useBlocker(
    ({ nextLocation }) =>
      dirty &&
      !["/login", "/password"].includes(nextLocation.pathname) &&
      (busy || !window.confirm("离开并放弃尚未保存的修改？")),
  );
  function dismiss() {
    if (!busy && (!dirty || window.confirm("放弃尚未保存的修改？"))) close();
  }
  const shifted = { kind: base.kind, startsOn: start, endsOn: end };
  const hits = overlapWith(shifted, versions);
  const proposed = firstAvailable(shifted, versions, businessToday());
  const entries = "sessions" in plan ? plan.sessions : plan.days;
  const current = entries[index];
  const related = versions.filter(
    (v) =>
      v.kind === base.kind &&
      v.effectiveFrom &&
      v.effectiveTo &&
      ((start && end && v.effectiveFrom <= end && v.effectiveTo >= start) ||
        overlapWith(base, [v]).length),
  );
  // A native date input emits an empty string while a date is being retyped.
  const anchor = useRef(start);
  function shift(day: string) {
    if (day && anchor.current) {
      const offset = distance(anchor.current, day);
      if (end) setEnd(addDays(end, offset));
      update(
        "sessions" in plan
          ? { sessions: moveDates(plan.sessions, offset) }
          : { days: moveDates(plan.days, offset) },
      );
    }
    if (day) anchor.current = day;
    setStart(day);
  }
  function changeDay(day: string) {
    if ("sessions" in plan)
      update({
        sessions: plan.sessions.map((v, i) =>
          i === index ? { ...v, day } : v,
        ),
      });
    else
      update({
        days: plan.days.map((v, i) => (i === index ? { ...v, day } : v)),
      });
  }
  const session = "sessions" in plan ? plan.sessions[index] : undefined;
  const mealDay = "days" in plan ? plan.days[index] : undefined;
  const foods = mealDay?.meals.flatMap((m) => m.items) ?? [];
  const energy =
    base.kind === "nutrition" && foods.length
      ? foods.reduce<number | null>((total, item) => {
          const food = base.foodReferences.find(
            (f) => f.versionId === item.foodVersionId,
          );
          return total == null || !food || item.grams == null
            ? null
            : total + (food.energyKcal * item.grams) / 100;
        }, 0)
      : null;
  const difference =
    energy == null || mealDay?.targets.energyKcal == null
      ? null
      : (Math.round(energy * 10) -
          Math.round(mealDay.targets.energyKcal * 10)) /
        10;
  return (
    <dialog
      ref={dialog}
      className="fn-dialog adjust"
      aria-label="调整草稿"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!dirty || busy || stale || !name.trim()) return;
          const common = {
            revision: base.revision,
            relationshipId: base.relationshipId,
            name: name.trim(),
            startsOn: start || null,
            endsOn: end || null,
          };
          setBusy(true);
          fail(undefined);
          try {
            const result = checked(
              await api.PUT("/api/v1/drafts/{draftId}", {
                params: {
                  path: { draftId: base.id },
                  header: { "X-FitNourish-Request": "web" },
                },
                body:
                  "sessions" in plan
                    ? { ...common, kind: "training", content: plan }
                    : { ...common, kind: "nutrition", content: plan },
              }),
            );
            cache.setQueryData(["plan-draft", me.id, result.id], result);
            saved(result);
          } catch (reason) {
            fail(reason);
            refresh();
          } finally {
            setBusy(false);
          }
        }}
      >
        <header>
          <CalendarClock />
          <h2>调整{base.kind === "training" ? "训练" : "营养"}草稿</h2>
          <small>修订 {base.revision}</small>
          <button
            type="button"
            className="fn-link"
            aria-label="关闭"
            onClick={dismiss}
            disabled={busy}
          >
            <X />
          </button>
        </header>
        <ErrorNotice error={error} />
        {stale && (
          <p role="alert">草稿已在别处更新。请关闭后重新打开以查看最新修订。</p>
        )}
        {!isAccessFailure(error) && (
          <fieldset disabled={busy || stale}>
            <div className="move-dates">
              <label>
                计划名称
                <input
                  value={name}
                  required
                  maxLength={200}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                开始日期 · 同步平移安排
                <input
                  type="date"
                  required
                  value={start}
                  onChange={(e) => shift(e.target.value)}
                />
              </label>
              <label>
                结束日期
                <input
                  type="date"
                  min={start}
                  required
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <div className="move-summary">
              {hits.length ? (
                <strong>
                  重叠日期{" "}
                  {hits.map((h) => dateRange(h.start, h.end)).join("、")}
                </strong>
              ) : (
                <span>
                  {partial
                    ? "仅核对已载入的版本"
                    : start && end
                      ? "与已交付计划无重叠"
                      : "请补齐计划日期"}
                </span>
              )}
              {proposed && proposed !== start && (
                <button
                  type="button"
                  className="fn-secondary"
                  onClick={() => shift(proposed)}
                >
                  顺延至 {shortDay(proposed)} <ArrowRight />
                </button>
              )}
              {start && base.startsOn && start !== base.startsOn && (
                <span>
                  整体{start > base.startsOn ? "延后" : "提前"}{" "}
                  {Math.abs(distance(base.startsOn, start))} 天
                </span>
              )}
              {partial && hits.length > 0 && <small>仅对比已加载版本</small>}
            </div>
            <div className="adjust-body">
              <aside>
                <h3>已交付安排</h3>
                {related.length === 0 && <small>草稿日期内暂无同类计划</small>}
                {related.map((v) => (
                  <section key={v.id}>
                    <strong>{v.name}</strong>
                    <small>{dateRange(v.effectiveFrom, v.effectiveTo)}</small>
                    {(v.kind === "training" ? v.workouts : v.days)
                      .filter(
                        (e) =>
                          e.day >= v.effectiveFrom! && e.day <= v.effectiveTo!,
                      )
                      .map((e) => (
                        <div
                          key={e.id}
                          data-hit={e.day >= start && e.day <= end}
                        >
                          <time>{shortDay(e.day)}</time>
                          {"title" in e
                            ? e.title
                            : e.meals.length +
                              " 餐 · " +
                              e.targets.energyKcal +
                              " kcal"}
                        </div>
                      ))}
                  </section>
                ))}
              </aside>
              <aside>
                <h3>草稿安排</h3>
                {entries.map((it, i) => (
                  <button
                    type="button"
                    className="fn-link"
                    key={it.id}
                    aria-pressed={i === index}
                    onClick={(e) => {
                      if (e.currentTarget.form?.reportValidity()) select(i);
                    }}
                  >
                    <span>
                      <small>
                        {it.day
                          ? shortDay(it.day) + " " + weekday(it.day)
                          : "未排期"}
                      </small>
                      {"title" in it
                        ? it.title || "未命名训练"
                        : it.meals.length +
                          " 餐 · " +
                          (it.targets.energyKcal ?? "—") +
                          " kcal"}
                    </span>
                    <ChevronRight />
                  </button>
                ))}
                {!entries.length && (
                  <small>暂无安排，可在完整编辑器中添加。</small>
                )}
              </aside>
              <section key={current?.id}>
                {current && (
                  <label className="entry-day">
                    安排日期
                    <input
                      aria-label="安排日期"
                      type="date"
                      value={current.day ?? ""}
                      onChange={(e) => changeDay(e.target.value)}
                    />
                  </label>
                )}
                {session && base.kind === "training" && "sessions" in plan && (
                  <>
                    <h3>{session.title || "未命名训练"}</h3>
                    {session.exercises.map((ex, i) => {
                      const ref = base.exerciseReferences.find(
                        (r) => r.versionId === ex.exerciseVersionId,
                      );
                      const keys = fieldsFor(ref?.measureKind);
                      const style = {
                        gridTemplateColumns:
                          "32px repeat(" + keys.length + ",minmax(0,1fr))",
                      };
                      const title = ref?.name ?? "未选择动作";
                      return (
                        <section key={ex.id}>
                          <b>
                            {title}
                            {ref && (
                              <small>
                                {" · "}
                                {ref.bodyPart} · {ref.equipment}
                              </small>
                            )}
                          </b>
                          <div className="set-inputs" style={style}>
                            <small>组</small>
                            {keys.map((k) => (
                              <small key={k}>{setFields[k].label}</small>
                            ))}
                          </div>
                          {ex.sets.map((set, j) => (
                            <div className="set-inputs" style={style} key={j}>
                              <span>{j + 1}</span>
                              {keys.map((k) => (
                                <input
                                  type="number"
                                  key={k}
                                  max={setFields[k].max}
                                  min={
                                    k === "kg" || k === "restSeconds" ? 0 : 1
                                  }
                                  step={k === "kg" ? 0.01 : 1}
                                  aria-label={
                                    title +
                                    " 第" +
                                    (j + 1) +
                                    "组 " +
                                    setFields[k].label
                                  }
                                  required={k === "restSeconds"}
                                  value={
                                    Number.isNaN(set[k]) ? "" : (set[k] ?? "")
                                  }
                                  onChange={(e) => {
                                    const copy = structuredClone(plan);
                                    const target =
                                      copy.sessions[index].exercises[i].sets[j];
                                    if (k === "restSeconds")
                                      target[k] = e.target.valueAsNumber;
                                    else target[k] = number(e.target.value);
                                    update(copy);
                                  }}
                                />
                              ))}
                            </div>
                          ))}
                        </section>
                      );
                    })}
                  </>
                )}
                {mealDay && base.kind === "nutrition" && "days" in plan && (
                  <>
                    <div className="adjust-energy" aria-live="polite">
                      <span>
                        菜单合计{" "}
                        <b>
                          {energy == null
                            ? "待补齐"
                            : formatted(energy) + " kcal"}
                        </b>
                      </span>
                      {difference != null && (
                        <span>
                          {difference === 0
                            ? "达到热量目标"
                            : (difference > 0 ? "高于" : "低于") +
                              "目标 " +
                              formatted(Math.abs(difference)) +
                              " kcal"}
                        </span>
                      )}
                    </div>
                    <div className="target-inputs">
                      {(
                        Object.keys(
                          nutrientLabels,
                        ) as (keyof typeof nutrientLabels)[]
                      ).map((k) => (
                        <label key={k}>
                          {nutrientLabels[k]}
                          <input
                            type="number"
                            min={0}
                            max={k === "energyKcal" ? 100000 : 10000}
                            step={0.0001}
                            value={mealDay.targets[k] ?? ""}
                            onChange={(e) => {
                              const copy = structuredClone(plan);
                              copy.days[index].targets[k] = number(
                                e.target.value,
                              );
                              update(copy);
                            }}
                          />
                        </label>
                      ))}
                    </div>
                    {mealDay.meals.map((m, i) => (
                      <section key={m.id}>
                        <b>{m.name || "未命名餐次"}</b>
                        {m.items.map((item, j) => (
                          <label key={item.id} className="entry-day">
                            {base.foodReferences.find(
                              (f) => f.versionId === item.foodVersionId,
                            )?.name ?? "未选择食物"}
                            （g）
                            <input
                              type="number"
                              min={0.01}
                              max={10000}
                              step={0.01}
                              value={item.grams ?? ""}
                              onChange={(e) => {
                                const copy = structuredClone(plan);
                                copy.days[index].meals[i].items[j].grams =
                                  number(e.target.value);
                                update(copy);
                              }}
                            />
                          </label>
                        ))}
                      </section>
                    ))}
                  </>
                )}
              </section>
            </div>
          </fieldset>
        )}
        <footer>
          {!busy && !dirty && !stale && !error && (
            <Link to={"/coach/drafts/" + draft.id}>
              完整编辑与交付 <ArrowRight />
            </Link>
          )}
          <small>仅保存草稿，学员的计划保持不变</small>
          <button
            type="button"
            className="fn-secondary"
            disabled={busy}
            onClick={dismiss}
          >
            取消
          </button>
          <button
            className="save-adjust"
            disabled={
              busy || !dirty || !name.trim() || stale || isAccessFailure(error)
            }
          >
            <Check />
            {busy ? "保存中…" : "保存草稿"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
