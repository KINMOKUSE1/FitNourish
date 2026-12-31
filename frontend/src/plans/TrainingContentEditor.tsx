import { PlanLine } from "./PlanLine";
import { Button, Input } from "../ui";
import { Exercises } from "./Exercises";
import { entries, move, type Content, type Exercise } from "./types";
export function TrainingContentEditor({
  focusId,
  value,
  onChange,
  references,
  day,
  disabled = false,
}: {
  focusId?: string;
  value: Content;
  onChange: (value: Content) => void;
  references: Exercise[];
  day: string;
  disabled?: boolean;
}) {
  const replace = (
    index: number,
    change: Partial<Content["sessions"][number]>,
  ) =>
    onChange({
      sessions: value.sessions.map((s, i) =>
        i === index ? { ...s, ...change } : s,
      ),
    });
  return (
    <fieldset disabled={disabled} className="step-fields">
      <legend>按日编排训练</legend>
      {value.sessions.map((session, index) => (
        <article
          hidden={!!focusId && session.id !== focusId}
          id={"entry-" + session.id}
          key={session.id}
          className="plan-session"
        >
          <PlanLine
            variant="session-head"
            initiallyOpen={!session.exercises.length || !session.day}
            label={"编辑训练 " + (index + 1) + " 日期和名称"}
            name={session.title || "未命名训练"}
            summary={
              <>
                <time>
                  {session.day?.slice(5).replace("-", " / ") ?? "待排期"}
                </time>
                <small>
                  {session.exercises.length} 个动作 ·{" "}
                  {session.exercises.reduce((sum, e) => sum + e.sets.length, 0)}{" "}
                  组
                </small>
              </>
            }
          >
            <div className="session-meta">
              <Input
                id={`session-title-${session.id}`}
                label="训练名称"
                maxLength={200}
                value={session.title}
                onChange={(e) => replace(index, { title: e.target.value })}
              />
              <Input
                id={`session-day-${session.id}`}
                label="训练日期"
                type="date"
                value={session.day ?? ""}
                onChange={(e) =>
                  replace(index, { day: e.target.value || null })
                }
              />
            </div>

            <div className="actions">
              <Button
                className="secondary"
                type="button"
                disabled={index === 0}
                onClick={() =>
                  onChange({ sessions: move(value.sessions, index, -1) })
                }
              >
                训练上移
              </Button>
              <Button
                className="secondary"
                type="button"
                disabled={index === value.sessions.length - 1}
                onClick={() =>
                  onChange({ sessions: move(value.sessions, index, 1) })
                }
              >
                训练下移
              </Button>
              <Button
                className="secondary"
                type="button"
                onClick={() =>
                  onChange({
                    sessions: [
                      ...value.sessions,
                      {
                        ...session,
                        id: crypto.randomUUID(),
                        exercises: entries(
                          session.exercises.map((e) => ({
                            ...e,
                            id: crypto.randomUUID(),
                          })),
                        ),
                      },
                    ],
                  })
                }
              >
                复制这次训练
              </Button>
              <Button
                className="danger"
                type="button"
                onClick={() =>
                  onChange({
                    sessions: value.sessions.filter((_, i) => i !== index),
                  })
                }
              >
                移除训练
              </Button>
            </div>
          </PlanLine>
          <Exercises
            compact
            value={session.exercises}
            references={references}
            onChange={(exercises) => replace(index, { exercises })}
          />
        </article>
      ))}
      {value.sessions.length === 0 && (
        <p>尚未安排训练。草稿可以不完整，交付前需要补齐。</p>
      )}
      <Button
        type="button"
        disabled={value.sessions.length >= 120}
        onClick={() =>
          onChange({
            sessions: [
              ...value.sessions,
              {
                id: crypto.randomUUID(),
                title: `训练 ${value.sessions.length + 1}`,
                day,
                exercises: [],
              },
            ],
          })
        }
      >
        添加一次训练
      </Button>
    </fieldset>
  );
}
