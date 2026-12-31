import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  checked,
  ApiFailure,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { Button, Input } from "../ui";
import { businessToday } from "../plans/types";
import { workoutQuery } from "./queries";
import { statuses } from "./status";
import { RecordDiscussion } from "../messages/Entry";
export type WorkoutRecord = components["schemas"]["WorkoutRecordView"];
type Exercise = WorkoutRecord["exercises"][number];
type Actual = Exercise["sets"][number];
const describe = (set: Partial<Pick<Actual, "kg" | "reps" | "seconds">>) =>
  set.kg != null
    ? `${set.kg} kg × ${set.reps} 次`
    : set.reps != null
      ? `${set.reps} 次`
      : `${set.seconds} 秒`;

export function WorkoutPage() {
  const me = useLoaderData<Identity>();
  const { workoutId = "" } = useParams();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const removalKey = useRequestKey();
  const [removing, setRemoving] = useState(false);
  const query = useQuery({
    ...workoutQuery(me.id, workoutId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const [editorKey, setEditorKey] = useState(0);
  const [error, setError] = useState<unknown>();
  const saved = async (record: WorkoutRecord) => {
    cache.setQueryData(["workout", me.id, workoutId], record);
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["calendar", me.id] }),
      cache.invalidateQueries({ queryKey: ["workouts", me.id] }),
    ]);
  };
  return (
    <section className="card home execution">
      <h1 className="sr-only">训练执行记录</h1>
      <p>
        <Link
          to={
            me.role === "student" ? "/student/workouts" : "/coach/relationships"
          }
        >
          返回训练记录
        </Link>
        {" · "}
        <Link to={me.role === "student" ? "/student/calendar" : "/coach"}>
          返回{me.role === "student" ? "日历" : "首页"}
        </Link>
      </p>
      <ErrorNotice error={query.error ?? error} />
      <Button
        className="quiet reload"
        onClick={async () => {
          if (!window.confirm("重新载入会替换未保存的输入，确定继续？")) return;
          const result = await query.refetch();
          if (result.error) setError(result.error);
          else {
            setEditorKey((value) => value + 1);
            setError(undefined);
          }
        }}
      >
        重新载入已保存记录
      </Button>
      {!isAccessFailure(query.error ?? error) && query.data && (
        <RecordEditor
          key={`${workoutId}:${editorKey}`}
          record={query.data}
          editable={me.role === "student"}
          saved={saved}
          reload={query.refetch}
        />
      )}
      {!isAccessFailure(query.error ?? error) && query.data?.canDiscuss && (
        <RecordDiscussion kind="workout" id={workoutId} />
      )}
      {!isAccessFailure(query.error ?? error) &&
        me.role === "student" &&
        query.data && (
          <Button
            className="danger"
            disabled={removing}
            onClick={async () => {
              if (
                !window.confirm(
                  "删除这次误录会清除实际组数和备注，已有反馈保留。确定继续？",
                )
              )
                return;
              setRemoving(true);
              setError(undefined);
              try {
                const body = { workoutId, revision: query.data!.revision };
                const result = await api.DELETE(
                  "/api/v1/workouts/{workoutId}",
                  {
                    params: {
                      path: { workoutId },
                      query: { revision: body.revision },
                      header: {
                        "X-FitNourish-Request": "web",
                        "Idempotency-Key": removalKey.keyFor(body),
                      },
                    },
                  },
                );
                if (result.error) throw new ApiFailure(result.error);
                await cache.invalidateQueries({
                  queryKey: ["workouts", me.id],
                });
                await cache.invalidateQueries({
                  queryKey: ["calendar", me.id],
                });
                navigate("/student/workouts");
              } catch (reason) {
                setError(reason);
              } finally {
                setRemoving(false);
              }
            }}
          >
            删除这次误录
          </Button>
        )}
    </section>
  );
}
function RecordEditor({
  record,
  editable,
  saved,
  reload,
}: {
  record: WorkoutRecord;
  editable: boolean;
  saved: (record: WorkoutRecord) => Promise<void>;
  reload: () => Promise<unknown>;
}) {
  const [restUntil, setRestUntil] = useState<number>();
  const [excluded, setExcluded] = useState<string[]>([]);
  // Advance other pending inputs through our own writes only. A gap means an external revision.
  const [localBase, setLocalBase] = useState(record.revision);
  const [localHead, setLocalHead] = useState(record.revision);
  const accept = async (updated: WorkoutRecord) => {
    if (record.revision !== localHead) setLocalBase(record.revision);
    setLocalHead(updated.revision);
    await saved(updated);
  };
  const safeRevision = (revision?: number) =>
    revision != null &&
    revision >= localBase &&
    revision <= localHead &&
    record.revision === localHead
      ? record.revision
      : (revision ?? record.revision);
  const [batch, setBatch] = useState<string[]>();
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState<unknown>();
  const requestKey = useRequestKey();
  const outstanding = record.exercises.flatMap((ex) =>
    (ex.targetSets ?? [])
      .filter((t) => !ex.sets.some((a) => a.setNo === t.setNo))
      .map((t) => ({ ex, t, id: "set-" + ex.exerciseOrder + "-" + t.setNo })),
  );
  const dirtyGroups = useRef(new Set<string>());
  const eligible = (id: string) => !dirtyGroups.current.has(id);
  const picked = outstanding.filter((x) => batch?.includes(x.id));
  async function confirmBatch() {
    setBatchBusy(true);
    setBatchError(undefined);
    let current = record;
    try {
      for (const { ex, t, id } of picked) {
        if (!eligible(id)) continue;
        const common = {
          revision: current.revision,
          exerciseVersionId: ex.exerciseVersionId,
        };
        const body =
          t.kg != null
            ? { ...common, mode: "weighted" as const, kg: t.kg, reps: t.reps! }
            : t.reps != null
              ? { ...common, mode: "bodyweight" as const, reps: t.reps }
              : { ...common, mode: "timed" as const, seconds: t.seconds! };
        current = checked(
          await api.PUT(
            "/api/v1/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
            {
              params: {
                path: {
                  workoutId: record.id,
                  exerciseOrder: ex.exerciseOrder,
                  setNo: t.setNo,
                },
                header: {
                  "X-FitNourish-Request": "web",
                  "Idempotency-Key": requestKey.keyFor({ id, body }),
                },
              },
              body,
            },
          ),
        );
        await accept(current);
      }
      setBatch(undefined);
    } catch (e) {
      setBatchError(e);
      await reload();
    } finally {
      setBatchBusy(false);
    }
  }
  const next = record.exercises
    .flatMap((ex) =>
      Array.from({ length: ex.expectedSets ?? 0 }, (_, i) => ({
        ex,
        n: i + 1,
      })),
    )
    .find(({ ex, n }) => !ex.sets.some((set) => set.setNo === n));
  const nextId = next
    ? "set-" + next.ex.exerciseOrder + "-" + next.n
    : undefined;
  useEffect(() => {
    const viewport = window.visualViewport;
    const ensureVisible = () => {
      const field = document.activeElement;
      if (!(field instanceof HTMLInputElement) || !field.closest(".set"))
        return;
      const row = field.closest(".set")!;
      const bounds = row.getBoundingClientRect();
      if (!bounds.height) return;
      const top = viewport?.offsetTop ?? 0;
      const height = viewport?.height ?? innerHeight;
      if (bounds.top < top + 64 || bounds.bottom > top + height - 16)
        window.scrollBy({
          top: bounds.top + bounds.height / 2 - (top + height / 2),
          behavior: "instant",
        });
    };
    window.addEventListener("resize", ensureVisible);
    viewport?.addEventListener("resize", ensureVisible);
    document.addEventListener("focusin", ensureVisible);
    return () => {
      window.removeEventListener("resize", ensureVisible);
      viewport?.removeEventListener("resize", ensureVisible);
      document.removeEventListener("focusin", ensureVisible);
    };
  }, []);
  const goNext = () =>
    document
      .getElementById(nextId ?? "finish")
      ?.scrollIntoView?.({ block: "center" });
  return (
    <>
      <div
        className="work-banner"
        data-live={editable && record.status === "in_progress"}
      >
        <h2>{record.title}</h2>
        <p>
          {record.performedOn}
          {record.isBackfill ? " · 补录" : ""}
          {record.slotId
            ? " · 计划训练"
            : editable
              ? " · 自主训练"
              : " · 个人实绩"}
        </p>
        <p>状态：{statuses[record.status]}</p>
        <p>
          已保存 {record.summary.savedSets} /{" "}
          {record.summary.plannedSets ?? "—"} 组 · 实际容量{" "}
          {record.summary.volumeKg} kg{" "}
          <span>
            {record.summary.totalReps} 次 · {record.summary.totalSeconds} 秒
          </span>
        </p>
        {record.summary.plannedSets != null && (
          <div className="segments" aria-hidden>
            {Array.from(
              { length: Math.min(100, record.summary.plannedSets) },
              (_, i) => (
                <i
                  key={i}
                  className={i < record.summary.savedSets ? "done" : ""}
                />
              ),
            )}
          </div>
        )}
      </div>
      {editable &&
        record.status === "in_progress" &&
        (outstanding.length > 0 || batch) && (
          <div className="batch">
            {!batch ? (
              <button
                className="secondary"
                onClick={() => {
                  setBatchError(undefined);
                  setExcluded([...dirtyGroups.current]);
                  setBatch(
                    outstanding.filter((x) => eligible(x.id)).map((x) => x.id),
                  );
                }}
              >
                批量确认
              </button>
            ) : (
              <fieldset disabled={batchBusy}>
                <legend>选择实际按目标完成的组</legend>
                <p className="hint">
                  已保存和手填中的组不参与，保存后仍需确认结束。
                </p>
                {record.exercises.map((ex) => {
                  const list = outstanding.filter(
                    (x) => x.ex === ex && !excluded.includes(x.id),
                  );
                  if (!list.length) return null;
                  const all = list.every((x) => batch.includes(x.id));
                  return (
                    <section key={ex.exerciseOrder}>
                      <div className="line">
                        <b>{ex.name}</b>
                        <button
                          className="quiet"
                          onClick={() =>
                            setBatch(
                              all
                                ? batch.filter(
                                    (id) => !list.some((x) => x.id === id),
                                  )
                                : [
                                    ...new Set([
                                      ...batch,
                                      ...list.map((x) => x.id),
                                    ]),
                                  ],
                            )
                          }
                        >
                          {all ? "取消全选" : "全选动作"}
                        </button>
                      </div>
                      {list.map((x) => (
                        <label key={x.id}>
                          <input
                            type="checkbox"
                            checked={batch.includes(x.id)}
                            onChange={(e) =>
                              setBatch(
                                e.target.checked
                                  ? [...batch, x.id]
                                  : batch.filter((id) => id !== x.id),
                              )
                            }
                          />
                          第 {x.t.setNo} 组 {describe(x.t)}
                        </label>
                      ))}
                    </section>
                  );
                })}
                <ErrorNotice error={batchError} />
                {batchError != null && (
                  <p>已保存的组会保留。请核对剩余组再重试。</p>
                )}
                <button
                  disabled={!picked.length}
                  onClick={() => void confirmBatch()}
                >
                  按目标保存 {picked.length} 组
                </button>
                <button
                  className="secondary"
                  onClick={() => setBatch(undefined)}
                >
                  取消
                </button>
              </fieldset>
            )}
          </div>
        )}
      {editable && next && !batch && record.status === "in_progress" && (
        <button className="next-set" onClick={goNext}>
          下一组 · {next.ex.name} / 第 {next.n} 组 ↓
        </button>
      )}
      {restUntil && record.status === "in_progress" && (
        <RestTimer
          key={restUntil}
          extend={() => setRestUntil(Math.max(restUntil, Date.now()) + 30000)}
          until={restUntil}
          skip={() => {
            setRestUntil(undefined);
            goNext();
          }}
        />
      )}
      {editable && record.status !== "in_progress" && (
        <p className="hint">修改后需重新确认结束。</p>
      )}
      {editable && record.exercises.length > 1 && (
        <nav aria-label="切换动作" className="moves">
          {record.exercises.map((ex) => (
            <button
              className="quiet"
              key={ex.exerciseOrder}
              onClick={() =>
                document
                  .getElementById("movement-" + ex.exerciseOrder)
                  ?.scrollIntoView({ block: "start" })
              }
            >
              {ex.name}{" "}
              <small>
                {ex.sets.length}/{ex.expectedSets ?? "—"}
              </small>
            </button>
          ))}
        </nav>
      )}
      <fieldset disabled={!!batch} className="work-sheet">
        {record.exercises.map((exercise) => (
          <section
            id={"movement-" + exercise.exerciseOrder}
            key={exercise.exerciseOrder}
            className="plan-exercise"
            data-kind={exercise.measureKind}
          >
            <h2>
              {exercise.exerciseOrder}. {exercise.name}
            </h2>
            {exercise.previous ? (
              <p>
                上次同动作（{exercise.previous.performedOn}）：
                {exercise.previous.sets
                  .map((set) => `第 ${set.setNo} 组 ${describe(set)}`)
                  .join("；")}
              </p>
            ) : (
              <p>暂无上次同动作记录。</p>
            )}
            {editable && (
              <div className="set-head">
                <span>组</span>
                <span>目标</span>
                <div>
                  {exercise.measureKind === "weighted_reps" && (
                    <span>实际 kg</span>
                  )}
                  <span>
                    {exercise.measureKind === "timed" ? "实际秒" : "实际次数"}
                  </span>
                  <span>保存</span>
                </div>
              </div>
            )}
            {editable ? (
              Array.from(
                { length: exercise.expectedSets ?? exercise.sets.length },
                (_, index) => index + 1,
              ).map((number) => (
                <SetEditor
                  current={
                    next?.ex === exercise &&
                    next.n === number &&
                    record.status === "in_progress"
                  }
                  dirtyGroups={dirtyGroups}
                  key={number}
                  number={number}
                  record={record}
                  exercise={exercise}
                  safeRevision={safeRevision}
                  saved={accept}
                  reload={reload}
                  rest={(seconds) =>
                    setRestUntil(
                      seconds > 0 ? Date.now() + seconds * 1000 : undefined,
                    )
                  }
                />
              ))
            ) : (
              <table className="compare">
                <thead>
                  <tr>
                    <th>组</th>
                    <th>计划</th>
                    <th>实际</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(
                    {
                      length: Math.max(
                        exercise.expectedSets ?? 0,
                        ...exercise.sets.map((s) => s.setNo),
                      ),
                    },
                    (_, i) => {
                      const target = exercise.targetSets?.find(
                          (s) => s.setNo === i + 1,
                        ),
                        actual = exercise.sets.find((s) => s.setNo === i + 1);
                      return (
                        <tr key={i}>
                          <td>{i + 1}</td>
                          <td>{target ? describe(target) : "—"}</td>
                          <td>
                            {actual ? (
                              <span>
                                第 {i + 1} 组：{describe(actual)}
                              </span>
                            ) : (
                              "未记录"
                            )}
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            )}
          </section>
        ))}
        {editable ? (
          <FinishEditor
            safeRevision={safeRevision}
            record={record}
            saved={accept}
            reload={reload}
          />
        ) : (
          record.notes && <p>学员备注：{record.notes}</p>
        )}
      </fieldset>
    </>
  );
}
function RestTimer({
  until,
  skip,
  extend,
}: {
  extend: () => void;
  until: number;
  skip: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <section aria-label="组间休息">
      <p role="status">
        {until > now
          ? `休息剩余 ${Math.ceil((until - now) / 1000)} 秒`
          : "休息结束，可以继续下一组。"}
      </p>
      <Button className="quiet" onClick={extend}>
        +30 秒
      </Button>
      <Button className="secondary" onClick={skip}>
        跳过休息
      </Button>
    </section>
  );
}
const inputValues = (
  actual?: Partial<Pick<Actual, "kg" | "seconds" | "reps">>,
) => ({
  kg: actual?.kg == null ? "" : String(actual.kg),
  reps: actual?.reps == null ? "" : String(actual.reps),
  seconds: actual?.seconds == null ? "" : String(actual.seconds),
});
function SetEditor({
  current,
  dirtyGroups,
  safeRevision,
  record,
  exercise,
  number,
  saved,
  reload,
  rest,
}: {
  record: WorkoutRecord;
  safeRevision: (v?: number) => number;
  current: boolean;
  dirtyGroups: RefObject<Set<string>>;
  exercise: Exercise;
  number: number;
  saved: (record: WorkoutRecord) => Promise<void>;
  reload: () => Promise<unknown>;
  rest: (seconds: number) => void;
}) {
  const actual = exercise.sets.find((set) => set.setNo === number);
  const target = exercise.targetSets?.find((set) => set.setNo === number);
  const id = useId();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState<number>();
  const requestKey = useRequestKey();
  const clearKey = useRequestKey();
  const [busy, setBusy] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { isSubmitting, isDirty },
  } = useForm({
    values: inputValues(actual),
    resetOptions: { keepDirtyValues: true },
  });
  const groupId = "set-" + exercise.exerciseOrder + "-" + number;
  useEffect(() => {
    const groups = dirtyGroups.current;
    if (isDirty) groups.add(groupId);
    return () => {
      groups.delete(groupId);
    };
  }, [dirtyGroups, groupId, isDirty]);
  const edited = () => setRevision((value) => value ?? record.revision);
  return (
    <form
      id={"set-" + exercise.exerciseOrder + "-" + number}
      data-dirty={isDirty}
      data-current={current}
      className={actual ? "set saved" : "set"}
      onSubmit={handleSubmit(async (values) => {
        setError(undefined);
        try {
          const common = {
            revision: safeRevision(revision),
            exerciseVersionId: exercise.exerciseVersionId,
          };
          const body =
            exercise.measureKind === "weighted_reps"
              ? {
                  ...common,
                  mode: "weighted" as const,
                  kg: Number(values.kg),
                  reps: Number(values.reps),
                }
              : exercise.measureKind === "bodyweight_reps"
                ? {
                    ...common,
                    mode: "bodyweight" as const,
                    reps: Number(values.reps),
                  }
                : {
                    ...common,
                    mode: "timed" as const,
                    seconds: Number(values.seconds),
                  };
          const result = checked(
            await api.PUT(
              "/api/v1/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
              {
                params: {
                  path: {
                    workoutId: record.id,
                    exerciseOrder: exercise.exerciseOrder,
                    setNo: number,
                  },
                  header: {
                    "X-FitNourish-Request": "web",
                    "Idempotency-Key": requestKey.keyFor(body),
                  },
                },
                body,
              },
            ),
          );
          reset(values);
          setRevision(undefined);
          requestKey.resetKey();
          await saved(result);
          if (!actual && !record.isBackfill && record.status === "in_progress")
            rest(
              result.summary.plannedSets === result.summary.savedSets
                ? 0
                : (target?.restSeconds ?? 0),
            );
        } catch (reason) {
          setError(reason);
          if (
            reason instanceof ApiFailure &&
            reason.code === "REVISION_CONFLICT"
          )
            await reload();
        }
      })}
    >
      <fieldset
        aria-label={"第 " + number + " 组"}
        disabled={busy || isSubmitting}
      >
        <legend>{number}</legend>
        {current && (
          <div className="now-set">
            <b>
              {exercise.name} · 第 {number} 组
            </b>
            <strong>{target ? describe(target) : "填写实际表现"}</strong>
            {target && (
              <small>
                {target.restSeconds
                  ? "组间休息 " + target.restSeconds + " 秒"
                  : "无组间休息"}
              </small>
            )}
          </div>
        )}
        <div className="line set-title">
          <p aria-label={target ? describe(target) : "无教练目标"}>
            {target
              ? target.kg != null
                ? target.kg + " × " + target.reps
                : describe(target)
              : "—"}
          </p>
          {target && !actual && !isDirty && record.status === "in_progress" && (
            <Button
              type="button"
              className="quick-save"
              aria-label="按目标完成"
              onClick={(e) => {
                const defaults = inputValues(target);
                for (const key of Object.keys(
                  defaults,
                ) as (keyof typeof defaults)[])
                  setValue(key, defaults[key], { shouldDirty: true });
                edited();
                e.currentTarget.form?.requestSubmit();
              }}
            >
              {current ? "按目标完成本组" : "按目标完成"}
            </Button>
          )}
        </div>
        {actual && <p className="confirmed">已保存：{describe(actual)}</p>}
        <ErrorNotice error={error} />
        {isDirty &&
          revision != null &&
          safeRevision(revision) !== record.revision && (
            <p role="alert">
              记录已有新修订，当前输入已保留，请核对后重新载入。
            </p>
          )}
        <div className="set-inputs">
          {exercise.measureKind === "weighted_reps" && (
            <Input
              id={`${id}-kg`}
              label="实际重量（kg）"
              inputMode="decimal"
              type="number"
              min={0}
              max={1000}
              step="0.01"
              required
              {...register("kg", { onChange: edited })}
            />
          )}
          {exercise.measureKind !== "timed" ? (
            <Input
              id={`${id}-reps`}
              label="实际次数"
              inputMode="numeric"
              type="number"
              min={1}
              max={1000}
              step={1}
              required
              {...register("reps", { onChange: edited })}
            />
          ) : (
            <Input
              id={`${id}-seconds`}
              label="实际时长（秒）"
              inputMode="numeric"
              type="number"
              min={1}
              max={86400}
              step={1}
              required
              {...register("seconds", { onChange: edited })}
            />
          )}
          <Button
            className={isDirty ? "commit-set" : "secondary"}
            aria-label="保存本组"
          >
            {isSubmitting ? "…" : actual && !isDirty ? "✓" : "保存"}
          </Button>
        </div>
        {actual && (
          <Button
            className="danger"
            type="button"
            onClick={async () => {
              if (!window.confirm("清除这一组实际值？训练将恢复为未完成。"))
                return;
              setBusy(true);
              setError(undefined);
              try {
                const body = {
                  revision: safeRevision(revision),
                  setNo: number,
                  exerciseOrder: exercise.exerciseOrder,
                };
                const result = checked(
                  await api.DELETE(
                    "/api/v1/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
                    {
                      params: {
                        path: {
                          workoutId: record.id,
                          exerciseOrder: exercise.exerciseOrder,
                          setNo: number,
                        },
                        query: { revision: body.revision },
                        header: {
                          "X-FitNourish-Request": "web",
                          "Idempotency-Key": clearKey.keyFor(body),
                        },
                      },
                    },
                  ),
                );
                reset(inputValues());
                setRevision(undefined);
                clearKey.resetKey();
                await saved(result);
              } catch (reason) {
                setError(reason);
                if (
                  reason instanceof ApiFailure &&
                  reason.code === "REVISION_CONFLICT"
                )
                  await reload();
              } finally {
                setBusy(false);
              }
            }}
          >
            清除此组实绩
          </Button>
        )}
      </fieldset>
    </form>
  );
}
function FinishEditor({
  safeRevision,
  record,
  saved,
  reload,
}: {
  safeRevision: (v?: number) => number;
  record: WorkoutRecord;
  saved: (record: WorkoutRecord) => Promise<void>;
  reload: () => Promise<unknown>;
}) {
  const [notes, setNotes] = useState<string>();
  const [day, setDay] = useState<string>();
  const [revision, setRevision] = useState<number>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const requestKey = useRequestKey();
  const end = async (status: WorkoutRecord["status"]) => {
    setBusy(true);
    setError(undefined);
    try {
      const body = {
        revision: safeRevision(revision),
        status,
        notes: notes ?? record.notes,
        performedOn: day ?? record.performedOn,
      };
      const result = checked(
        await api.PATCH("/api/v1/workouts/{workoutId}/status", {
          params: {
            path: { workoutId: record.id },
            header: { "X-FitNourish-Request": "web" },
          },
          headers: { "Idempotency-Key": requestKey.keyFor(body) },
          body,
        }),
      );
      setNotes(undefined);
      setDay(undefined);
      setRevision(undefined);
      requestKey.resetKey();
      await saved(result);
    } catch (reason) {
      setError(reason);
      if (reason instanceof ApiFailure && reason.code === "REVISION_CONFLICT")
        await reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id="finish">
      <h2>确认训练状态</h2>
      <ErrorNotice error={error} />
      <fieldset disabled={busy}>
        <Input
          id="performed-day"
          label="实际训练日期"
          type="date"
          required
          max={businessToday()}
          value={day ?? record.performedOn}
          onChange={(e) => {
            setDay(e.target.value);
            setRevision((value) => value ?? record.revision);
          }}
        />
        <label htmlFor="workout-notes">训练备注</label>
        <textarea
          id="workout-notes"
          maxLength={1000}
          value={notes ?? record.notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setRevision((value) => value ?? record.revision);
          }}
        />
        <div className="actions end-actions">
          <Button
            disabled={record.summary.savedSets !== record.summary.plannedSets}
            onClick={() => void end("completed")}
          >
            完整结束
          </Button>
          <Button
            disabled={
              record.summary.savedSets === 0 ||
              record.summary.savedSets === record.summary.plannedSets
            }
            onClick={() => void end("partial")}
          >
            部分结束
          </Button>
          <Button
            disabled={record.summary.savedSets !== 0}
            onClick={() => void end("skipped")}
          >
            标记跳过
          </Button>
          {record.status !== "in_progress" && (
            <Button onClick={() => void end("in_progress")}>
              重新打开并续练
            </Button>
          )}
        </div>
      </fieldset>
    </section>
  );
}
