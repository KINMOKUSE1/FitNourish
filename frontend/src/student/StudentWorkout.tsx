import { openConversation } from "../messages/actions";
import { conversationReturn } from "./message-display";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useBlocker,
  useLoaderData,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  MessageCircle,
  MoreHorizontal,
  TimerReset,
  X,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Progress } from "../../preview/ui/progress";
import { Textarea } from "../../preview/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import { api, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  ApiFailure,
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { businessToday } from "../plans/types";
import { workoutQuery } from "../workouts/queries";
import { statuses } from "../workouts/status";
import { requestedDay } from "./plan-display";
import { ExercisePicture } from "./ExercisePicture";
type RecordView = components["schemas"]["WorkoutRecordView"];
type Exercise = RecordView["exercises"][number];
type Actual = Exercise["sets"][number];
type Values = { kg: string; reps: string; seconds: string };
type Pending = { values: Values; baseline: string };
type Position = { order: number; number: number };
const keyFor = (order: number, number: number) => `${order}:${number}`;
const signature = (actual?: Actual) => JSON.stringify(actual ?? null);
const valuesFor = (value?: {
  kg?: number | null;
  reps?: number | null;
  seconds?: number | null;
}): Values => ({
  kg: value?.kg == null ? "" : String(value.kg),
  reps: value?.reps == null ? "" : String(value.reps),
  seconds: value?.seconds == null ? "" : String(value.seconds),
});
const label = (value?: {
  kg?: number | null;
  reps?: number | null;
  seconds?: number | null;
}) =>
  !value
    ? "未设置"
    : value.seconds != null
      ? `${value.seconds} 秒`
      : `${value.kg != null ? `${value.kg} kg × ` : ""}${value.reps ?? "—"} 次`;
function numbers(exercise: Exercise) {
  return Array.from(
    {
      length:
        exercise.expectedSets ??
        Math.max(
          0,
          ...exercise.sets.map((s) => s.setNo),
          ...(exercise.targetSets?.map((s) => s.setNo) ?? []),
        ),
    },
    (_, i) => i + 1,
  );
}
export function StudentWorkout() {
  const me = useLoaderData<Identity>(),
    { workoutId = "" } = useParams();
  return <WorkoutSession key={workoutId} me={me} workoutId={workoutId} />;
}
function WorkoutSession({
  me,
  workoutId,
}: {
  me: Identity;
  workoutId: string;
}) {
  const cache = useQueryClient(),
    navigate = useNavigate();
  const [search] = useSearchParams();
  const fromCalendar = search.get("from") === "calendar";
  const fromHistory = search.get("from") === "history";
  const historyReturn =
    "/student/workouts" +
    (search.get("exerciseId")
      ? "?exerciseId=" + encodeURIComponent(search.get("exerciseId")!)
      : "");
  const discussionContext = fromCalendar
    ? "&context=calendar"
    : fromHistory
      ? "&context=history" +
        (search.get("exerciseId")
          ? "&exerciseId=" + encodeURIComponent(search.get("exerciseId")!)
          : "")
      : "";
  const options = workoutQuery(me.id, workoutId);
  const query = useQuery({ ...options, refetchOnMount: false });
  const [drafts, setDrafts] = useState<Record<string, Pending>>({});
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<number>();
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  const [error, setError] = useState<unknown>(),
    [notice, setNotice] = useState("");
  const [restUntil, setRestUntil] = useState<number>();
  const [batch, setBatch] = useState<Position[]>();
  const [finish, setFinish] = useState(false),
    [settings, setSettings] = useState(false);
  const [correction, setCorrection] = useState(false);
  const [notes, setNotes] = useState<string>(),
    [day, setDay] = useState<string>();
  const writeKey = useRequestKey(),
    statusKey = useRequestKey(),
    removeKey = useRequestKey(),
    clearKey = useRequestKey();
  const discarded = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !discarded.current &&
      !["/login", "/password"].includes(nextLocation.pathname) &&
      Object.keys(drafts).length > 0 &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useRefreshOnFocus(query.refetch, !busy);
  useEffect(() => {
    if (!Object.keys(drafts).length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [drafts]);
  const record = !isAccessFailure(query.error) ? query.data : undefined;
  const requestedComment =
    search.get("feedback") === "1" && !!record?.canDiscuss;
  const discussion = useQuery({
    queryKey: ["record-discussion", me.id, "workout", workoutId],
    enabled: requestedComment,
    retry: false,
    queryFn: () => openConversation({ workoutLogId: workoutId }),
  });
  useEffect(() => {
    if (requestedComment && discussion.data)
      navigate(
        `/student/conversations/${discussion.data.id}?kind=feedback&source=workout${discussionContext}`,
        { replace: true },
      );
  }, [requestedComment, discussion.data, navigate, discussionContext]);
  const refreshRelated = () => {
    void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
    void cache.invalidateQueries({ queryKey: ["workouts", me.id] });
    void cache.invalidateQueries({ queryKey: ["progress", me.id] });
  };
  const publish = (next: RecordView) => {
    cache.setQueryData(options.queryKey, next);
    refreshRelated();
  };
  const currentRecord = () => cache.getQueryData<RecordView>(options.queryKey)!;
  const write = async (
    current: RecordView,
    exercise: Exercise,
    number: number,
    values: Values,
  ) => {
    const common = {
      revision: current.revision,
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
              workoutId,
              exerciseOrder: exercise.exerciseOrder,
              setNo: number,
            },
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": writeKey.keyFor(body),
            },
          },
          body,
        },
      ),
    );
    writeKey.resetKey();
    publish(result);
    return result;
  };
  const startBusy = () => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setNotice("");
    return true;
  };
  const stopBusy = () => {
    lock.current = false;
    setBusy(false);
  };
  const report = async (reason: unknown) => {
    setError(reason);
    if (reason instanceof ApiFailure && reason.code === "REVISION_CONFLICT")
      await query.refetch();
  };
  const saveSet = async (
    exercise: Exercise,
    number: number,
    values: Values,
  ) => {
    if (!startBusy()) return;
    try {
      const current = currentRecord(),
        position = keyFor(exercise.exerciseOrder, number),
        pending = drafts[position];
      const latest = current.exercises.find(
        (e) => e.exerciseOrder === exercise.exerciseOrder,
      )!;
      if (
        pending &&
        pending.baseline !==
          signature(latest.sets.find((s) => s.setNo === number))
      )
        throw new Error("set-changed");
      await write(current, latest, number, values);
      setSelected(exercise.exerciseOrder);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[position];
        return next;
      });
      setNotice(`第 ${number} 组已保存`);
      const seconds =
        exercise.targetSets?.find((s) => s.setNo === number)?.restSeconds ?? 0;
      // Evaluated after a successful save event, never during render.
      setRestUntil(() =>
        seconds > 0 ? Date.now() + seconds * 1000 : undefined,
      );
    } catch (reason) {
      if (reason instanceof Error && reason.message === "set-changed")
        setNotice(
          "这一组已在其他页面更新。输入已保留，点“使用已保存值”核对后再改。",
        );
      else await report(reason);
    } finally {
      stopBusy();
    }
  };
  const eligible = (only?: number): Position[] =>
    record?.exercises
      .filter((e) => only == null || e.exerciseOrder === only)
      .flatMap((exercise) =>
        numbers(exercise)
          .filter((number) => {
            const position = keyFor(exercise.exerciseOrder, number),
              target = exercise.targetSets?.find((s) => s.setNo === number);
            return (
              !exercise.sets.some((s) => s.setNo === number) &&
              !excluded.has(position) &&
              !drafts[position] &&
              target &&
              (exercise.measureKind === "weighted_reps"
                ? target.kg != null && target.reps != null
                : exercise.measureKind === "timed"
                  ? target.seconds != null
                  : target.reps != null)
            );
          })
          .map((number) => ({ order: exercise.exerciseOrder, number })),
      ) ?? [];
  const confirmBatch = async () => {
    if (!batch || !startBusy()) return;
    let count = 0;
    try {
      let current = currentRecord();
      for (const position of batch) {
        const exercise = current.exercises.find(
          (e) => e.exerciseOrder === position.order,
        )!;
        if (exercise.sets.some((s) => s.setNo === position.number)) continue;
        const target = exercise.targetSets?.find(
          (s) => s.setNo === position.number,
        );
        if (!target) continue;
        current = await write(
          current,
          exercise,
          position.number,
          valuesFor(target),
        );
        count++;
      }
      setBatch(undefined);
      setNotice(`已按计划保存 ${count} 组`);
    } catch (reason) {
      setBatch(undefined);
      setNotice(`已保存 ${count} 组，其余组尚未保存，可以重试。`);
      await report(reason);
    } finally {
      stopBusy();
    }
  };
  const clearSet = async (exercise: Exercise, number: number) => {
    if (!window.confirm(`清除第 ${number} 组的实际值？`) || !startBusy())
      return;
    try {
      const current = currentRecord();
      const body = {
        revision: current.revision,
        exerciseOrder: exercise.exerciseOrder,
        setNo: number,
      };
      const next = checked(
        await api.DELETE(
          "/api/v1/workouts/{workoutId}/exercises/{exerciseOrder}/sets/{setNo}",
          {
            params: {
              path: {
                workoutId,
                exerciseOrder: exercise.exerciseOrder,
                setNo: number,
              },
              query: { revision: current.revision },
              header: {
                "X-FitNourish-Request": "web",
                "Idempotency-Key": clearKey.keyFor(body),
              },
            },
          },
        ),
      );
      clearKey.resetKey();
      publish(next);
      setSelected(exercise.exerciseOrder);
      setNotice(`已清除第 ${number} 组`);
    } catch (reason) {
      await report(reason);
    } finally {
      stopBusy();
    }
  };
  const changeStatus = async (
    status: RecordView["status"],
    nextDay?: string,
  ) => {
    if (!startBusy()) return;
    try {
      const current = currentRecord();
      const body = {
        revision: current.revision,
        status,
        notes: notes ?? current.notes,
        performedOn: nextDay ?? current.performedOn,
      };
      const next = checked(
        await api.PATCH("/api/v1/workouts/{workoutId}/status", {
          params: {
            path: { workoutId },
            header: { "X-FitNourish-Request": "web" },
          },
          headers: { "Idempotency-Key": statusKey.keyFor(body) },
          body,
        }),
      );
      statusKey.resetKey();
      publish(next);
      setFinish(false);
      setSettings(false);
      setCorrection(false);
      setDay(undefined);
      setNotes(undefined);
      setNotice(status === "in_progress" ? "可以继续记录" : "本次训练已保存");
    } catch (reason) {
      await report(reason);
    } finally {
      stopBusy();
    }
  };
  const leave = () =>
    navigate(
      conversationReturn(search) ??
        (fromHistory
          ? historyReturn
          : `/${fromCalendar ? "student/calendar" : "student"}?day=${record?.performedOn ?? requestedDay(search.get("day"))}`),
    );
  if (!record)
    return (
      <div className="student-session-loading">
        <Button variant="ghost" onClick={leave}>
          <ArrowLeft size={18} />
          {conversationReturn(search)
            ? "返回评论"
            : fromCalendar
              ? "返回日历"
              : fromHistory
                ? "返回训练记录"
                : "返回今日"}
        </Button>
        <ErrorNotice error={query.error} />
        {query.error ? (
          <Button onClick={() => void query.refetch()}>重新加载训练</Button>
        ) : (
          <p role="status">正在载入训练…</p>
        )}
      </div>
    );
  const exercise =
    record.exercises.find((e) => e.exerciseOrder === selected) ??
    record.exercises.find((e) => e.sets.length < numbers(e).length) ??
    record.exercises[0];
  const expected =
    record.summary.plannedSets ??
    record.exercises.reduce((n, e) => n + numbers(e).length, 0);
  const editable = record.status === "in_progress" || correction;
  const allSaved = record.summary.savedSets === expected && expected > 0;
  return (
    <div className="student-session">
      <header className="student-session-header">
        <Button
          variant="ghost"
          size="icon"
          aria-label={
            conversationReturn(search)
              ? "返回评论"
              : fromCalendar
                ? "返回日历"
                : fromHistory
                  ? "返回训练记录"
                  : "返回今日"
          }
          disabled={busy}
          onClick={leave}
        >
          <ArrowLeft size={22} />
        </Button>
        <div>
          <span>
            {record.performedOn} · {statuses[record.status]}
          </span>
          <h1>{record.title}</h1>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="训练选项"
          disabled={busy}
          onClick={() => {
            setDay(record.performedOn);
            setSettings(true);
          }}
        >
          <MoreHorizontal size={22} />
        </Button>
      </header>
      <div className="student-session-progress">
        <div>
          <strong>
            {record.summary.savedSets}
            <small> / {expected} 组已记录</small>
          </strong>
          <span>{record.exercises.length} 个动作</span>
        </div>
        <Progress
          value={expected ? (record.summary.savedSets / expected) * 100 : 0}
          aria-label="已保存组次进度"
        />
      </div>
      <div className="student-exercise-switcher" aria-label="切换动作">
        {record.exercises.map((item, index) => (
          <button
            type="button"
            key={item.exerciseOrder}
            aria-pressed={exercise?.exerciseOrder === item.exerciseOrder}
            onClick={() => setSelected(item.exerciseOrder)}
          >
            <ExercisePicture name={item.name} />
            <span>
              <small>动作 {index + 1}</small>
              <strong>{item.name}</strong>
              <em>
                {item.sets.length}/{numbers(item).length} 组
              </em>
            </span>
            {item.sets.length === numbers(item).length &&
              item.sets.length > 0 && <Check size={15} />}
          </button>
        ))}
      </div>
      <div className="student-session-body">
        <ErrorNotice error={error ?? discussion.error} />
        {notice && (
          <p role="status" className="student-save-notice">
            {notice}
          </p>
        )}
        {exercise && (
          <section className="student-current-exercise">
            <div className="student-section-line">
              <div>
                <p className="student-eyebrow">
                  动作 {record.exercises.indexOf(exercise) + 1} /{" "}
                  {record.exercises.length}
                </p>
                <h2>{exercise.name}</h2>
              </div>
              <ExercisePicture name={exercise.name} />
            </div>
            {exercise.previous && (
              <details className="student-previous">
                <summary>
                  上次 · {exercise.previous.performedOn}
                  <ChevronDown size={15} />
                </summary>
                <p>
                  {exercise.previous.sets
                    .map((s) => `第 ${s.setNo} 组 ${label(s)}`)
                    .join("；")}
                </p>
              </details>
            )}
            <div
              className={
                "student-set-labels " +
                (exercise.measureKind !== "weighted_reps" ? "unweighted" : "")
              }
            >
              <span>组</span>
              {exercise.measureKind === "weighted_reps" && <span>重量 kg</span>}
              <span>
                {exercise.measureKind === "timed" ? "时长 秒" : "次数"}
              </span>
              <span>完成</span>
            </div>
            {numbers(exercise).map((number) => {
              const position = keyFor(exercise.exerciseOrder, number),
                actual = exercise.sets.find((s) => s.setNo === number),
                target = exercise.targetSets?.find((s) => s.setNo === number),
                pending = drafts[position];
              const values = pending?.values ?? valuesFor(actual);
              const omitted = excluded.has(position) && !actual;
              const change = (field: keyof Values, value: string) =>
                setDrafts((prev) => ({
                  ...prev,
                  [position]: {
                    values: { ...values, [field]: value },
                    baseline: prev[position]?.baseline ?? signature(actual),
                  },
                }));
              return (
                <div
                  className={
                    "student-set " +
                    (actual && !pending ? "saved " : "") +
                    (omitted ? "omitted" : "")
                  }
                  key={position}
                  role="group"
                  aria-label={`第 ${number} 组`}
                >
                  <form
                    className={
                      "student-set-inputs " +
                      (exercise.measureKind !== "weighted_reps"
                        ? "unweighted"
                        : "")
                    }
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveSet(exercise, number, values);
                    }}
                  >
                    <span className="student-set-number">{number}</span>
                    {exercise.measureKind === "weighted_reps" && (
                      <Input
                        aria-label={`第 ${number} 组实际重量 kg`}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={1000}
                        step="0.01"
                        required
                        disabled={!editable || busy || omitted}
                        value={values.kg}
                        onChange={(e) => change("kg", e.target.value)}
                      />
                    )}
                    <Input
                      aria-label={`第 ${number} 组实际${exercise.measureKind === "timed" ? "时长秒" : "次数"}`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={exercise.measureKind === "timed" ? 86400 : 1000}
                      step={1}
                      required
                      disabled={!editable || busy || omitted}
                      value={
                        exercise.measureKind === "timed"
                          ? values.seconds
                          : values.reps
                      }
                      onChange={(e) =>
                        change(
                          exercise.measureKind === "timed" ? "seconds" : "reps",
                          e.target.value,
                        )
                      }
                    />
                    <Button
                      size="icon"
                      variant={actual && !pending ? "secondary" : "outline"}
                      aria-label={
                        actual && !pending
                          ? `第 ${number} 组已保存`
                          : `保存第 ${number} 组`
                      }
                      disabled={
                        !editable || busy || omitted || (!!actual && !pending)
                      }
                      type="submit"
                    >
                      <Check size={20} />
                    </Button>
                  </form>
                  <div className="student-set-caption">
                    <span>
                      {pending
                        ? actual
                          ? `已保存：${label(actual)} · 有修改未保存`
                          : "有修改 · 未保存"
                        : actual
                          ? "已保存"
                          : omitted
                            ? "本次未做"
                            : target
                              ? `计划 ${label(target)}`
                              : "填写实际完成量"}
                    </span>
                    {editable && !actual && (
                      <button
                        disabled={busy}
                        type="button"
                        onClick={() =>
                          setExcluded((prev) => {
                            const next = new Set(prev);
                            if (next.has(position)) next.delete(position);
                            else next.add(position);
                            return next;
                          })
                        }
                      >
                        {omitted ? "继续记录" : "这组未做"}
                      </button>
                    )}
                    {actual && editable && !pending && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void clearSet(exercise, number)}
                      >
                        清除此组
                      </button>
                    )}
                    {pending && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setDrafts((prev) => {
                            const next = { ...prev };
                            delete next[position];
                            return next;
                          })
                        }
                      >
                        {actual ? "使用已保存值" : "清空输入"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {editable && eligible(exercise.exerciseOrder).length > 0 && (
              <Button
                variant="outline"
                className="student-exercise-confirm"
                disabled={busy}
                onClick={() => setBatch(eligible(exercise.exerciseOrder))}
              >
                <CheckCheck size={18} />
                这个动作按计划完成
              </Button>
            )}
            {record.exercises.indexOf(exercise) <
              record.exercises.length - 1 && (
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setSelected(
                    record.exercises[record.exercises.indexOf(exercise) + 1]
                      .exerciseOrder,
                  );
                  setRestUntil(undefined);
                }}
              >
                下一个动作
                <ChevronRight size={17} />
              </Button>
            )}
          </section>
        )}
        {record.canDiscuss && (
          <Button
            variant="ghost"
            className="student-discussion"
            disabled={busy}
            onClick={async () => {
              if (Object.keys(drafts).length) {
                setNotice("先保存修改的组次，再打开记录评论。");
                return;
              }
              if (!startBusy()) return;
              try {
                const row = await openConversation({ workoutLogId: record.id });
                navigate(
                  `/student/conversations/${row.id}?kind=feedback&source=workout${discussionContext}`,
                );
              } catch (reason) {
                await report(reason);
              } finally {
                stopBusy();
              }
            }}
          >
            <MessageCircle size={18} />
            和教练聊聊这次训练
          </Button>
        )}
      </div>
      {restUntil && (
        <RestCountdown
          until={restUntil}
          close={() => setRestUntil(undefined)}
        />
      )}
      <footer className="student-session-actions">
        {editable ? (
          <>
            <Button
              variant="outline"
              disabled={busy || !eligible().length}
              onClick={() => setBatch(eligible())}
            >
              <CheckCheck size={18} />
              按计划完成
            </Button>
            <Button
              className="student-primary"
              disabled={busy}
              onClick={() => setFinish(true)}
            >
              结束训练
              <ChevronRight size={17} />
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => setCorrection(true)}>
              更正记录
            </Button>
            <Button className="student-primary" onClick={leave}>
              回到今日
              <Check size={18} />
            </Button>
          </>
        )}
      </footer>
      <Dialog
        open={!!batch}
        onOpenChange={(open) => {
          if (!open && !busy) setBatch(undefined);
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>这 {batch?.length} 组都按计划完成了吗？</DialogTitle>
            <DialogDescription>
              只补未保存的组，已记录的实际值、正在修改的组和标记未做的组会保留。
            </DialogDescription>
          </DialogHeader>
          <Button
            className="student-primary"
            disabled={busy}
            onClick={() => void confirmBatch()}
          >
            {busy ? "正在逐组保存…" : `确认做过，保存 ${batch?.length} 组`}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setBatch(undefined)}
          >
            返回逐组记录
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={finish}
        onOpenChange={(open) => {
          if (!busy) setFinish(open);
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>
              {allSaved ? "练完了，保存这次训练" : "结束本次训练"}
            </DialogTitle>
            <DialogDescription>
              已记录 {record.summary.savedSets} / {expected} 组
              {allSaved ? "" : "，没做的组会保持未完成"}。
            </DialogDescription>
          </DialogHeader>
          {Object.keys(drafts).length > 0 ? (
            <p role="alert">
              还有 {Object.keys(drafts).length}{" "}
              组修改未保存，先返回逐组保存或恢复原值。
            </p>
          ) : (
            <>
              <label htmlFor="student-finish-notes">
                今天练得怎么样？<span className="student-optional">选填</span>
              </label>
              <Textarea
                id="student-finish-notes"
                maxLength={1000}
                placeholder="比如：最后一组有点吃力，下次继续。"
                value={notes ?? record.notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <ErrorNotice error={error} />
              <Button
                className="student-primary"
                disabled={busy}
                onClick={() =>
                  void changeStatus(
                    record.summary.savedSets === 0
                      ? "skipped"
                      : allSaved
                        ? "completed"
                        : "partial",
                  )
                }
              >
                {busy
                  ? "正在保存…"
                  : record.summary.savedSets === 0
                    ? "本次未训练"
                    : allSaved
                      ? "保存并结束"
                      : "保存已做的组并结束"}
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setFinish(false)}
          >
            继续记录
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>还有组次没有保存</DialogTitle>
            <DialogDescription>
              留下继续记录，或放弃未保存的修改。已保存的组次不会丢失。
            </DialogDescription>
          </DialogHeader>
          <Button
            className="student-primary"
            onClick={() => {
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            继续记录
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (blocker.state === "blocked") blocker.proceed();
            }}
          >
            放弃未保存修改并离开
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={settings}
        onOpenChange={(open) => {
          if (!busy) setSettings(open);
        }}
      >
        <DialogContent className="student-dialog">
          <DialogHeader>
            <DialogTitle>训练选项</DialogTitle>
            <DialogDescription>{record.title}</DialogDescription>
          </DialogHeader>
          <label htmlFor="student-session-day">实际训练日期</label>
          <Input
            id="student-session-day"
            type="date"
            max={businessToday()}
            required
            value={day ?? record.performedOn}
            onChange={(e) => setDay(e.target.value)}
          />
          <ErrorNotice error={error} />
          <Button
            disabled={
              busy ||
              !day ||
              day > businessToday() ||
              !!Object.keys(drafts).length
            }
            onClick={() => void changeStatus(record.status, day)}
          >
            保存日期
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("删除这次误录及实际组次？")) return;
              if (!startBusy()) return;
              try {
                const current = currentRecord();
                const body = { workoutId, revision: current.revision };
                checked(
                  await api.DELETE("/api/v1/workouts/{workoutId}", {
                    params: {
                      path: { workoutId },
                      query: { revision: current.revision },
                      header: {
                        "X-FitNourish-Request": "web",
                        "Idempotency-Key": removeKey.keyFor(body),
                      },
                    },
                  }),
                );
                discarded.current = true;
                setDrafts({});
                refreshRelated();
                navigate("/student");
              } catch (reason) {
                await report(reason);
              } finally {
                stopBusy();
              }
            }}
          >
            删除误录
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function RestCountdown({ until, close }: { until: number; close: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <aside className="student-rest-timer" aria-label="组间休息">
      <TimerReset size={20} />
      <div>
        <strong>
          {seconds
            ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
            : "休息结束"}
        </strong>
        <span>{seconds ? "组间休息" : "准备好就开始下一组"}</span>
      </div>
      <Button variant="ghost" size="sm" onClick={close}>
        {seconds ? "跳过" : "关闭"}
        <X size={16} />
      </Button>
    </aside>
  );
}
