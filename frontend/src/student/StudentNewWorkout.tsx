import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLoaderData, useNavigate } from "react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Dumbbell,
  Minus,
  Plus,
  Trash2,
} from "lucide-react";
import { Root as Label } from "@radix-ui/react-label";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import type { Identity } from "../api";
import type { components } from "../api.generated";
import type { Exercise } from "../library/types";
import { kinds } from "../library/types";
import { ErrorNotice, useRequestKey } from "../requests";
import { businessToday } from "../business-time";
import { createAutonomousWorkout } from "../workouts/mutations";
import { workoutQuery } from "../workouts/queries";
import { requestedDay } from "./plan-display";
import { StudentExercisePicker } from "./StudentExercisePicker";
import { ExercisePicture } from "./ExercisePicture";
import { useEditorExit } from "./useEditorExit";
type RecordView = components["schemas"]["WorkoutRecordView"];
export function StudentNewWorkout() {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    navigate = useNavigate();
  const [title, setTitle] = useState("自主训练"),
    [day, setDay] = useState(businessToday()),
    [entries, setEntries] = useState<{ exercise: Exercise; count: string }[]>(
      [],
    ),
    [picker, setPicker] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [validation, setValidation] = useState(""),
    [created, setCreated] = useState<RecordView>();
  const lock = useRef(false),
    requestKey = useRequestKey();
  const exit = useEditorExit(
    !created &&
      (entries.length > 0 || title !== "自主训练" || day !== businessToday()),
    busy,
    () => navigate("/student/workouts"),
  );
  useEffect(() => {
    if (created)
      navigate(`/student/workouts/${created.id}?from=history`, {
        replace: true,
      });
  }, [created, navigate]);
  const move = (index: number, delta: number) =>
    setEntries((old) => {
      const next = [...old],
        target = index + delta;
      if (target < 0 || target >= next.length) return old;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const changeCount = (id: string, value: string) => {
    setValidation("");
    setEntries((old) =>
      old.map((e) => (e.exercise.id === id ? { ...e, count: value } : e)),
    );
  };
  return (
    <div className="student-new-workout-page">
      <div className="student-subpage-heading">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="返回训练记录"
          disabled={busy}
          onClick={() => exit.onOpenChange(false)}
        >
          <ArrowLeft size={21} />
        </Button>
        <h1>准备自主训练</h1>
      </div>
      <form
        id="student-new-workout"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (lock.current || created) return;
          setValidation("");
          if (!title.trim()) {
            setValidation("给这次训练起个名字");
            return;
          }
          if (
            !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
            requestedDay(day) !== day ||
            day > businessToday()
          ) {
            setValidation("请选择今天或以前的训练日期");
            return;
          }
          if (!entries.length) {
            setValidation("先添加一个训练动作");
            return;
          }
          const invalid = entries.find(
            (e) =>
              !Number.isInteger(Number(e.count)) ||
              Number(e.count) < 1 ||
              Number(e.count) > 50,
          );
          if (invalid) {
            setValidation(`${invalid.exercise.name}的组数请填写1—50的整数`);
            return;
          }
          lock.current = true;
          setBusy(true);
          setError(undefined);
          try {
            const body = {
              slotId: null,
              performedOn: day,
              title: title.trim(),
              exercises: entries.map((e) => ({
                exerciseVersionId: e.exercise.versionId,
                setCount: Number(e.count),
              })),
            };
            const record = await createAutonomousWorkout(
              body,
              requestKey.keyFor(body),
            );
            cache.setQueryData(workoutQuery(me.id, record.id).queryKey, record);
            void cache.invalidateQueries({ queryKey: ["workouts", me.id] });
            void cache.invalidateQueries({ queryKey: ["calendar", me.id] });
            setCreated(record);
          } catch (reason) {
            setError(reason);
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy || !!created}>
          <div className="student-new-workout-basics">
            <div>
              <Label htmlFor="personal-workout-name">训练名称</Label>
              <Input
                id="personal-workout-name"
                className="h-11 text-base md:text-base"
                maxLength={200}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setValidation("");
                }}
              />
            </div>
            <div>
              <Label htmlFor="personal-workout-day">训练日期</Label>
              <Input
                id="personal-workout-day"
                type="date"
                className="h-11 text-base md:text-base"
                max={businessToday()}
                value={day}
                onChange={(e) => {
                  setDay(e.target.value);
                  setValidation("");
                }}
              />
            </div>
          </div>
          <div className="student-new-workout-line">
            <h2>
              本次动作<span>{entries.length} / 30</span>
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={entries.length >= 30}
              onClick={() => setPicker(true)}
            >
              <Plus size={16} />
              添加动作
            </Button>
          </div>
          {!entries.length && (
            <section className="student-new-workout-empty">
              <Dumbbell size={40} />
              <h2>这次想练什么？</h2>
              <p>从动作库选好动作，组数可以随后调整。</p>
              <Button
                type="button"
                className="student-primary"
                onClick={() => setPicker(true)}
              >
                <Plus size={18} />
                选择第一个动作
              </Button>
            </section>
          )}
          <div className="student-new-workout-exercises">
            {entries.map((entry, index) => (
              <article key={entry.exercise.id}>
                <div className="student-new-exercise-heading">
                  <ExercisePicture name={entry.exercise.name} />
                  <div>
                    <small>
                      {String(index + 1).padStart(2, "0")} ·{" "}
                      {entry.exercise.bodyPart}
                    </small>
                    <h3>{entry.exercise.name}</h3>
                    <p>{kinds[entry.exercise.measureKind]}</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`移除${entry.exercise.name}`}
                    onClick={() =>
                      setEntries((old) =>
                        old.filter((e) => e.exercise.id !== entry.exercise.id),
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </Button>
                </div>
                <div className="student-new-exercise-controls">
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`上移${entry.exercise.name}`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={17} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`下移${entry.exercise.name}`}
                      disabled={index === entries.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={17} />
                    </Button>
                  </div>
                  <div className="student-set-stepper">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`减少${entry.exercise.name}组数`}
                      disabled={Number(entry.count) <= 1}
                      onClick={() =>
                        changeCount(
                          entry.exercise.id,
                          String(Math.max(1, Number(entry.count) - 1)),
                        )
                      }
                    >
                      <Minus size={17} />
                    </Button>
                    <Label
                      className="sr-only"
                      htmlFor={`sets-${entry.exercise.id}`}
                    >
                      {entry.exercise.name}组数
                    </Label>
                    <Input
                      id={`sets-${entry.exercise.id}`}
                      className="h-11 text-base md:text-base"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={50}
                      step={1}
                      value={entry.count}
                      onChange={(e) =>
                        changeCount(entry.exercise.id, e.target.value)
                      }
                    />
                    <span>组</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`增加${entry.exercise.name}组数`}
                      disabled={Number(entry.count) >= 50}
                      onClick={() =>
                        changeCount(
                          entry.exercise.id,
                          String(Math.min(50, Number(entry.count) + 1)),
                        )
                      }
                    >
                      <Plus size={17} />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </fieldset>
        <ErrorNotice error={error} />
        {validation && (
          <p role="alert" className="student-new-workout-validation">
            {validation}
          </p>
        )}
      </form>
      <p className="student-new-workout-hint">
        {day < businessToday()
          ? "补录这一天的训练，进入后填写实际完成的组次。"
          : "进入训练后，再填写每一组实际完成的重量、次数或时长。"}
      </p>
      <footer className="student-new-workout-action">
        <span>
          {entries.length}个动作 ·{" "}
          {entries.every(
            (e) =>
              Number.isInteger(Number(e.count)) &&
              Number(e.count) >= 1 &&
              Number(e.count) <= 50,
          )
            ? entries.reduce((sum, e) => sum + Number(e.count), 0)
            : "—"}
          组
        </span>
        <Button
          form="student-new-workout"
          className="student-primary"
          disabled={busy || !!created || !entries.length}
        >
          {busy ? "正在建立…" : day < businessToday() ? "进入补录" : "开始记录"}
          <ArrowRight size={18} />
        </Button>
      </footer>
      {picker && (
        <StudentExercisePicker
          mode="add"
          selected={entries.map((e) => e.exercise.id)}
          close={() => setPicker(false)}
          select={(exercise) =>
            setEntries((old) =>
              old.length >= 30 || old.some((e) => e.exercise.id === exercise.id)
                ? old
                : [...old, { exercise, count: "3" }],
            )
          }
        />
      )}
      {exit.confirmation}
    </div>
  );
}
