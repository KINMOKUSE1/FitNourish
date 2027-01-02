import { StudentWorkout } from "../student/StudentWorkout";
import {CoachWorkoutDetail} from "../coach/WorkoutDetail";
import { useEffect, useId, useState } from "react";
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
  return me.role === "student" ? <StudentWorkout /> : <ExistingWorkoutPage />;
}
function ExistingWorkoutPage() {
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
  if(me.role==="coach")return query.error||error?<ErrorNotice error={query.error??error}/>:query.data?<CoachWorkoutDetail record={query.data}/>:<p role="status">正在载入训练…</p>;
  return (
    <section className="card home">
      <h1>训练执行记录</h1>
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
  return (
    <>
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
        已保存 {record.summary.savedSets} / {record.summary.plannedSets ?? "—"}{" "}
        组 · 实际容量 {record.summary.volumeKg} kg · 次数{" "}
        {record.summary.totalReps} · 时长 {record.summary.totalSeconds} 秒
      </p>
      {restUntil && (
        <RestTimer until={restUntil} skip={() => setRestUntil(undefined)} />
      )}
      {editable && (
        <p>
          目标不会自动计为实际。逐组保存后可以离开续练；更正会恢复未完成状态，请重新确认结束。
        </p>
      )}
      {record.exercises.map((exercise) => (
        <section key={exercise.exerciseOrder} className="plan-exercise">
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
          {editable ? (
            Array.from(
              { length: exercise.expectedSets ?? exercise.sets.length },
              (_, index) => index + 1,
            ).map((number) => (
              <SetEditor
                key={number}
                number={number}
                record={record}
                exercise={exercise}
                saved={saved}
                reload={reload}
                rest={(seconds) =>
                  setRestUntil(
                    seconds > 0 ? Date.now() + seconds * 1000 : undefined,
                  )
                }
              />
            ))
          ) : (
            <div className="mt-4 overflow-auto rounded-md border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th>组次</th>
                    {!!exercise.targetSets?.length && <th>计划目标</th>}
                    <th>本次实绩</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(
                    new Set(
                      [...(exercise.targetSets ?? []), ...exercise.sets].map(
                        (s) => s.setNo,
                      ),
                    ),
                  )
                    .sort((a, b) => a - b)
                    .map((n) => {
                      const target = exercise.targetSets?.find(
                        (s) => s.setNo === n,
                      );
                      const actual = exercise.sets.find((s) => s.setNo === n);
                      return (
                        <tr key={n} className="border-t">
                          <td>第 {n} 组</td>
                          {!!exercise.targetSets?.length && (
                            <td>{target ? describe(target) : "—"}</td>
                          )}
                          <td className="font-medium">
                            {actual ? describe(actual) : "未记录"}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
              {!exercise.sets.length && !exercise.targetSets?.length && (
                <p className="p-4">暂无组次实绩</p>
              )}
            </div>
          )}
        </section>
      ))}
      {editable ? (
        <FinishEditor record={record} saved={saved} reload={reload} />
      ) : (
        record.notes && <p>学员备注：{record.notes}</p>
      )}
    </>
  );
}
function RestTimer({ until, skip }: { until: number; skip: () => void }) {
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
      <Button onClick={skip}>跳过休息</Button>
    </section>
  );
}
const inputValues = (actual?: Actual) => ({
  kg: actual?.kg == null ? "" : String(actual.kg),
  reps: actual?.reps == null ? "" : String(actual.reps),
  seconds: actual?.seconds == null ? "" : String(actual.seconds),
});
function SetEditor({
  record,
  exercise,
  number,
  saved,
  reload,
  rest,
}: {
  record: WorkoutRecord;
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
    formState: { isSubmitting, isDirty },
  } = useForm({
    values: inputValues(actual),
    resetOptions: { keepDirtyValues: true },
  });
  const edited = () => setRevision((value) => value ?? record.revision);
  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        setError(undefined);
        try {
          const common = {
            revision: revision ?? record.revision,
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
          rest(target?.restSeconds ?? 0);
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
      <fieldset disabled={busy || isSubmitting}>
        <legend>第 {number} 组</legend>
        <p>目标：{target ? describe(target) : "自主训练，无教练目标"}</p>
        {actual && <p>已保存：{describe(actual)}</p>}
        <ErrorNotice error={error} />
        {isDirty && revision != null && revision !== record.revision && (
          <p role="alert">记录已有新修订，当前输入已保留，请核对后重新载入。</p>
        )}
        {exercise.measureKind === "weighted_reps" && (
          <Input
            id={`${id}-kg`}
            label="实际重量（kg）"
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
            type="number"
            min={1}
            max={86400}
            step={1}
            required
            {...register("seconds", { onChange: edited })}
          />
        )}
        <Button>{isSubmitting ? "正在保存…" : "保存本组"}</Button>
        {actual && (
          <Button
            type="button"
            onClick={async () => {
              if (!window.confirm("清除这一组实际值？训练将恢复为未完成。"))
                return;
              setBusy(true);
              setError(undefined);
              try {
                const body = {
                  revision: revision ?? record.revision,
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
  record,
  saved,
  reload,
}: {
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
        revision: revision ?? record.revision,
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
    <section>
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
        <div className="actions">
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
