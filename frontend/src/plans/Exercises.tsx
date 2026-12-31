import { PlanLine } from "./PlanLine";
import { useId, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { api, type Identity } from "../api";
import { Button } from "../ui";
import { checked, ErrorNotice } from "../requests";
import {
  emptyEntry,
  emptyTarget,
  move,
  type Entry,
  type Exercise,
  type Target,
} from "./types";
const kinds = {
  weighted_reps: "负重次数",
  bodyweight_reps: "徒手次数",
  timed: "计时",
};
export function Exercises({
  compact = false,
  value,
  onChange,
  references,
  disabled = false,
}: {
  compact?: boolean;
  value: Entry[];
  onChange: (value: Entry[]) => void;
  references: Exercise[];
  disabled?: boolean;
}) {
  const [chosen, remember] = useState<Record<string, Exercise>>({});
  return (
    <fieldset disabled={disabled} className="step-fields">
      <legend>动作与每组目标</legend>
      {value.length === 0 && <p>尚未添加动作，可以先保存草稿。</p>}
      {value.map((entry, index) => {
        const ex =
          entry.exerciseVersionId &&
          (chosen[entry.exerciseVersionId] ??
            references.find((e) => e.versionId === entry.exerciseVersionId));
        const rests = [...new Set(entry.sets.map((t) => t.restSeconds))];
        return (
          <PlanLine
            key={entry.id}
            initiallyOpen={!compact || !ex || !entry.sets.length}
            name={
              (index + 1).toString().padStart(2, "0") +
              "　" +
              (ex ? ex.name : "选择动作")
            }
            label={"编辑动作 " + (index + 1)}
            summary={
              <>
                <span className="set-sequence">
                  {entry.sets.map((t, i) => (
                    <span key={i}>
                      {t.seconds != null
                        ? t.seconds + " 秒"
                        : (t.kg == null ? "" : t.kg + " kg × ") +
                          (t.reps ?? "待填") +
                          " 次"}
                    </span>
                  ))}
                </span>
                <small>
                  {entry.sets.length} 组 ·{" "}
                  {rests.length === 1 ? "休 " + rests[0] + " s" : "逐组休息"}
                </small>
              </>
            }
          >
            <ExerciseBlock
              remember={(e) =>
                remember((prev) => ({ ...prev, [e.versionId]: e }))
              }
              value={entry}
              references={ex ? [ex, ...references] : references}
              onChange={(changed) =>
                onChange(value.map((e, i) => (i === index ? changed : e)))
              }
            />
            <div className="actions">
              <Button
                className="secondary"
                type="button"
                disabled={index === 0}
                onClick={() => onChange(move(value, index, -1))}
              >
                动作上移
              </Button>
              <Button
                className="secondary"
                type="button"
                disabled={index === value.length - 1}
                onClick={() => onChange(move(value, index, 1))}
              >
                动作下移
              </Button>
              <Button
                className="danger"
                type="button"
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                移除动作
              </Button>
            </div>
          </PlanLine>
        );
      })}
      <Button
        type="button"
        disabled={value.length >= 30}
        onClick={() => onChange([...value, emptyEntry()])}
      >
        添加动作
      </Button>
    </fieldset>
  );
}
function ExerciseBlock({
  remember,
  value,
  onChange,
  references,
}: {
  remember: (e: Exercise) => void;
  value: Entry;
  onChange: (value: Entry) => void;
  references: Exercise[];
}) {
  const me = useLoaderData<Identity>();
  const id = useId();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["exercise-choices", me.id, search],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/library/exercises", {
          params: { query: { search, cursor: pageParam ?? undefined } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const choices = query.data?.pages.flatMap((p) => p.items) ?? [];
  const selected =
    choices.find((e) => e.versionId === value.exerciseVersionId) ??
    references.find((e) => e.versionId === value.exerciseVersionId);
  const set = (index: number, changed: Target) =>
    onChange({
      ...value,
      sets: value.sets.map((s, i) => (i === index ? changed : s)),
    });
  return (
    <>
      <details className="resource-picker" open={!value.exerciseVersionId}>
        <summary>
          {value.exerciseVersionId ? "更换动作" : "选择动作"}
          {selected && (
            <span>
              {" "}
              · {selected.name} · {selected.equipment}
            </span>
          )}
        </summary>
        <div className="choice-row">
          <div>
            <label htmlFor={`${id}-search`}>搜索可选动作</label>
            <div className="actions">
              <input
                id={`${id}-search`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={200}
              />
              <Button
                className="secondary"
                type="button"
                onClick={() => setSearch(input)}
              >
                搜索动作
              </Button>
            </div>
            <ErrorNotice error={query.error} />
          </div>
          <div>
            <label htmlFor={`${id}-choice`}>选择动作</label>
            <select
              id={`${id}-choice`}
              value={value.exerciseVersionId ?? ""}
              onChange={(event) => {
                const exercise = choices.find(
                  (e) => e.versionId === event.target.value,
                );
                if (exercise) remember(exercise);
                onChange({
                  ...value,
                  exerciseVersionId: exercise?.versionId ?? null,
                  sets: value.sets.map((s) => ({
                    ...s,
                    kg: exercise?.measureKind === "weighted_reps" ? s.kg : null,
                    reps: exercise?.measureKind !== "timed" ? s.reps : null,
                    seconds:
                      exercise?.measureKind === "timed" ? s.seconds : null,
                  })),
                });
              }}
            >
              <option value="">暂未选择</option>
              {value.exerciseVersionId &&
                !choices.some(
                  (e) => e.versionId === value.exerciseVersionId,
                ) && (
                  <option value={value.exerciseVersionId}>
                    {selected?.name ?? "原动作版本"}
                    （当前不在可选列表，请搜索或替换）
                  </option>
                )}
              {choices.map((e) => (
                <option key={e.versionId} value={e.versionId}>
                  {e.name} · {kinds[e.measureKind]} · {e.equipment}
                </option>
              ))}
            </select>
          </div>
        </div>
        {query.hasNextPage && (
          <Button
            className="secondary"
            type="button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            更多可选动作
          </Button>
        )}
        {selected && (
          <p>
            {selected.bodyPart} · {kinds[selected.measureKind]} ·{" "}
            {selected.instructions}
          </p>
        )}
      </details>
      {value.sets.map((target, index) => (
        <fieldset key={index} className="target-row">
          <legend>第 {index + 1} 组</legend>
          {selected?.measureKind === "weighted_reps" && (
            <NumberField
              label="目标重量（kg）"
              value={target.kg}
              step="0.01"
              min={0}
              changed={(kg) => set(index, { ...target, kg })}
            />
          )}
          {selected?.measureKind !== "timed" && (
            <NumberField
              label="目标次数"
              value={target.reps}
              min={1}
              changed={(reps) => set(index, { ...target, reps })}
            />
          )}
          {selected?.measureKind === "timed" && (
            <NumberField
              label="目标时长（秒）"
              value={target.seconds}
              min={1}
              changed={(seconds) => set(index, { ...target, seconds })}
            />
          )}
          <NumberField
            label="组间休息（秒，留空为0）"
            min={0}
            value={target.restSeconds}
            changed={(restSeconds) =>
              set(index, { ...target, restSeconds: restSeconds ?? 0 })
            }
          />
          <Button
            className="danger"
            type="button"
            onClick={() =>
              onChange({
                ...value,
                sets: value.sets.filter((_, i) => i !== index),
              })
            }
          >
            移除本组
          </Button>
        </fieldset>
      ))}
      <Button
        type="button"
        disabled={value.sets.length >= 50}
        onClick={() =>
          onChange({
            ...value,
            sets: [...value.sets, { ...(value.sets.at(-1) ?? emptyTarget()) }],
          })
        }
      >
        添加一组
      </Button>
    </>
  );
}
function NumberField({
  label,
  value,
  changed,
  min,
  step = "1",
}: {
  label: string;
  value: number | null;
  changed: (value: number | null) => void;
  min: number;
  step?: string;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        min={min}
        step={step}
        value={value ?? ""}
        onChange={(e) =>
          changed(e.target.value === "" ? null : e.target.valueAsNumber)
        }
      />
    </div>
  );
}
