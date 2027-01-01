import { useState } from "react";
import {
  Plus,
  Copy,
  ChevronUp,
  ChevronDown,
  Trash2,
  Dumbbell,
  Files,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "../../preview/ui/dropdown-menu";
import { Input } from "../ui";
import { TemplateWorkbench } from "./TemplateWorkbench";
import { entries, move, type Content, type Exercise } from "./types";

export function TrainingContentEditor({
  value,
  onChange,
  references,
  day,
  disabled = false,
  onUseTemplate,
}: {
  value: Content;
  onChange: (value: Content) => void;
  references: Exercise[];
  day: string;
  disabled?: boolean;
  onUseTemplate?: () => void;
}) {
  const [active, setActive] = useState(value.sessions[0]?.id ?? "");
  const session =
    value.sessions.find((s) => s.id === active) ?? value.sessions[0];
  const index = value.sessions.findIndex((s) => s.id === session?.id);
  const replace = (change: Partial<Content["sessions"][number]>) => {
    if (session)
      onChange({
        sessions: value.sessions.map((s) =>
          s.id === session.id ? { ...s, ...change } : s,
        ),
      });
  };
  function add() {
    const next = {
      id: crypto.randomUUID(),
      title: `训练 ${value.sessions.length + 1}`,
      day,
      exercises: [],
    };
    onChange({ sessions: [...value.sessions, next] });
    setActive(next.id);
  }
  return (
    <fieldset disabled={disabled} className="draft-training-workspace">
      <legend className="sr-only">按日编排训练</legend>
      <aside className="draft-session-sidebar">
        <header>
          <Dumbbell size={16} aria-hidden="true" />
          <strong>本计划</strong>
          <span>{value.sessions.length} 场</span>
        </header>
        <ScrollArea className="min-h-0 flex-1">
          <nav aria-label="训练安排" className="draft-session-list">
            {value.sessions.map((s, i) => (
              <Button
                key={s.id}
                type="button"
                variant="ghost"
                className="h-auto w-full justify-start whitespace-normal rounded-md px-3 py-3 text-left"
                aria-pressed={session?.id === s.id}
                onClick={() => setActive(s.id)}
              >
                <span className="draft-session-index">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <strong>{s.title || "未命名训练"}</strong>
                  <small>
                    {s.day ?? "未设日期"} · {s.exercises.length} 动作
                  </small>
                </span>
              </Button>
            ))}
          </nav>
        </ScrollArea>
        <div className="draft-session-add">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={value.sessions.length >= 120}
            onClick={add}
          >
            <Plus aria-hidden="true" />
            安排一次训练
          </Button>
          {onUseTemplate && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={value.sessions.length >= 120}
              onClick={onUseTemplate}
            >
              <Files aria-hidden="true" />
              使用私人模板
            </Button>
          )}
        </div>
      </aside>
      <div className="draft-session-canvas">
        {session ? (
          <>
            <header className="draft-session-meta">
              <Input
                id={`session-title-${session.id}`}
                label="训练名称"
                className="h-8"
                maxLength={200}
                value={session.title}
                onChange={(e) => replace({ title: e.target.value })}
              />
              <Input
                id={`session-day-${session.id}`}
                label="训练日期"
                className="h-8"
                type="date"
                value={session.day ?? ""}
                onChange={(e) => replace({ day: e.target.value || null })}
              />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label="训练操作"
                    disabled={disabled}
                  >
                    <MoreHorizontal aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    disabled={index <= 0 || disabled}
                    onSelect={() =>
                      onChange({ sessions: move(value.sessions, index, -1) })
                    }
                  >
                    <ChevronUp aria-hidden="true" />
                    上移训练
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={index >= value.sessions.length - 1 || disabled}
                    onSelect={() =>
                      onChange({ sessions: move(value.sessions, index, 1) })
                    }
                  >
                    <ChevronDown aria-hidden="true" />
                    下移训练
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={value.sessions.length >= 120 || disabled}
                    onSelect={() => {
                      const copy = {
                        ...session,
                        id: crypto.randomUUID(),
                        exercises: entries(
                          session.exercises.map((e) => ({
                            ...e,
                            id: crypto.randomUUID(),
                          })),
                        ),
                      };
                      onChange({ sessions: [...value.sessions, copy] });
                      setActive(copy.id);
                    }}
                  >
                    <Copy aria-hidden="true" />
                    复制训练
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={disabled}
                    onSelect={() =>
                      onChange({
                        sessions: value.sessions.filter(
                          (s) => s.id !== session.id,
                        ),
                      })
                    }
                  >
                    <Trash2 aria-hidden="true" />
                    移除训练
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </header>
            <TemplateWorkbench
              key={session.id}
              layout="list"
              disabled={disabled}
              value={session.exercises}
              references={references}
              onChange={(exercises) => replace({ exercises })}
            />
          </>
        ) : (
          <div className="draft-empty-workspace">
            <Dumbbell size={36} strokeWidth={1.5} aria-hidden="true" />
            <h2>安排第一次训练</h2>
            <div className="flex gap-2">
              <Button type="button" onClick={add}>
                <Plus aria-hidden="true" />
                安排一次训练
              </Button>
              {onUseTemplate && (
                <Button type="button" variant="outline" onClick={onUseTemplate}>
                  <Files aria-hidden="true" />
                  使用模板
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </fieldset>
  );
}
