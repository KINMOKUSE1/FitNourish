import { Button, Input } from "../ui";
import { Exercises } from "./Exercises";
import { entries, move, type Content, type Exercise } from "./types";
export function TrainingContentEditor({
  value,
  onChange,
  references,
  day,
  disabled = false,
}: {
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
          key={session.id}
          id={"entry-" + session.id}
          className="plan-session scroll-mt-16"
        >
          <h2>训练 {index + 1}</h2>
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
            onChange={(e) => replace(index, { day: e.target.value || null })}
          />
          <Exercises
            value={session.exercises}
            references={references}
            onChange={(exercises) => replace(index, { exercises })}
          />
          <div className="actions">
            <Button
              type="button"
              disabled={index === 0}
              onClick={() =>
                onChange({ sessions: move(value.sessions, index, -1) })
              }
            >
              训练上移
            </Button>
            <Button
              type="button"
              disabled={index === value.sessions.length - 1}
              onClick={() =>
                onChange({ sessions: move(value.sessions, index, 1) })
              }
            >
              训练下移
            </Button>
            <Button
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
