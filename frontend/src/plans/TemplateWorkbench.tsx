import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import {
  Plus,
  Search,
  Dumbbell,
  ChevronUp,
  ChevronDown,
  Trash2,
} from "lucide-react";
import { Input } from "../../preview/ui/input";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import { Button } from "../../preview/ui/button";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import { api, type Identity } from "../api";
import { checked, ErrorNotice } from "../requests";
import { assetFor } from "../library/LibraryBrowse";
import {
  emptyEntry,
  emptyTarget,
  move,
  type Entry,
  type Exercise,
  type Target,
} from "./types";
export function TemplateWorkbench({
  value,
  onChange,
  references,
  layout = "tabs",
  disabled = false,
}: {
  value: Entry[];
  onChange: (v: Entry[]) => void;
  references: Exercise[];
  layout?: "tabs" | "list";
  disabled?: boolean;
}) {
  const me = useLoaderData<Identity>();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [input, setInput] = useState(""),
    [search, setSearch] = useState(""),
    [active, setActive] = useState(0);
  const query = useInfiniteQuery({
    queryKey: ["template-exercise-catalog", me.id, search],
    enabled: layout === "tabs" || pickerOpen,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/library/exercises", {
          params: { query: { search, cursor: pageParam || undefined } },
        }),
      ),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const items = query.data?.pages.flatMap((p) => p.items) || [];
  const index = Math.min(active, Math.max(0, value.length - 1)),
    entry = value[index];
  const ref = (id: string | null) =>
    items.find((e) => e.versionId === id) ||
    references.find((e) => e.versionId === id);
  const exercise = entry ? ref(entry.exerciseVersionId) : undefined;
  const catalog = (
    <aside className="template-catalog">
      <div className="template-catalog-search">
        <div className="relative">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute top-3 left-3 text-muted-foreground"
          />
          <Input
            aria-label="搜索动作"
            placeholder="搜索动作名称…"
            className="pl-9 bg-white"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setSearch(e.target.value);
            }}
          />
        </div>
      </div>
      <ErrorNotice error={query.error} />
      <div className="template-catalog-items">
        {items.map((item) => {
          const img = assetFor(item.name);
          return (
            <button
              type="button"
              key={item.id}
              disabled={disabled || value.length >= 30}
              onClick={() => {
                const e = emptyEntry();
                onChange([
                  ...value,
                  {
                    ...e,
                    exerciseVersionId: item.versionId,
                    sets: Array.from({ length: 3 }, () => emptyTarget()),
                  },
                ]);
                setActive(value.length);
                if (layout === "list") setPickerOpen(false);
              }}
            >
              <span className="catalog-thumb">
                {img ? (
                  <img src={img.images[0]} alt="" />
                ) : (
                  <Dumbbell size={20} aria-hidden="true" />
                )}
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.bodyPart} · {item.equipment}
                </small>
              </span>
              <Plus size={15} aria-hidden="true" />
            </button>
          );
        })}
        {query.hasNextPage && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void query.fetchNextPage()}
          >
            更多动作
          </Button>
        )}
      </div>
    </aside>
  );
  if (layout === "list")
    return (
      <div className="draft-exercise-editor">
        <header>
          <strong>
            动作与组次 <span>{value.length} 个动作</span>
          </strong>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || value.length >= 30}
            onClick={() => setPickerOpen(true)}
          >
            <Plus aria-hidden="true" />
            添加动作
          </Button>
        </header>
        <ScrollArea className="min-h-0 flex-1">
          <div className="draft-exercise-cards">
            {value.length ? (
              value.map((current, i) => (
                <fieldset
                  disabled={disabled}
                  className="draft-exercise-card"
                  key={current.id}
                >
                  <legend className="sr-only">动作 {i + 1}</legend>
                  <ExerciseTargets
                    entry={current}
                    index={i}
                    entries={value}
                    exercise={ref(current.exerciseVersionId)}
                    onChange={onChange}
                    disabled={disabled}
                  />
                </fieldset>
              ))
            ) : (
              <div className="draft-exercise-empty">
                <Dumbbell size={32} aria-hidden="true" />
                <span>为这场训练添加动作</span>
                <Button
                  type="button"
                  variant="outline"
                  disabled={disabled}
                  onClick={() => setPickerOpen(true)}
                >
                  <Plus aria-hidden="true" />
                  添加动作
                </Button>
              </div>
            )}
          </div>
        </ScrollArea>
        <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
          <DialogContent className="desk exercise-picker-dialog sm:max-w-xl h-[min(620px,85dvh)] gap-0 p-0 overflow-hidden">
            <DialogHeader className="px-5 py-4 pr-12 border-b">
              <DialogTitle>添加动作</DialogTitle>
              <DialogDescription>选中动作后加入当前训练</DialogDescription>
            </DialogHeader>
            {catalog}
          </DialogContent>
        </Dialog>
      </div>
    );
  return (
    <div className="template-workbench">
      {catalog}
      <div className="template-canvas">
        {value.length ? (
          <>
            <nav aria-label="已选动作" className="selected-exercises">
              {value.map((e, i) => (
                <button
                  type="button"
                  key={e.id}
                  aria-pressed={index === i}
                  onClick={() => setActive(i)}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {ref(e.exerciseVersionId)?.name || "原动作版本"}
                </button>
              ))}
            </nav>
            <ExerciseTargets
              entry={entry}
              index={index}
              entries={value}
              exercise={exercise}
              onChange={onChange}
              onSelect={setActive}
              disabled={disabled}
            />
          </>
        ) : (
          <div className="template-canvas-empty">
            <Dumbbell size={42} strokeWidth={1} aria-hidden="true" />
            <h3>从左侧选择动作</h3>
            <span>建立常用动作组合</span>
          </div>
        )}
      </div>
    </div>
  );
}
function ExerciseTargets({
  entry,
  index,
  entries: value,
  exercise,
  onChange,
  onSelect = () => {},
  disabled = false,
}: {
  entry: Entry;
  index: number;
  entries: Entry[];
  exercise?: Exercise;
  onChange: (value: Entry[]) => void;
  onSelect?: (index: number) => void;
  disabled?: boolean;
}) {
  const setActive = onSelect;
  const update = (next: Entry) =>
    onChange(value.map((current, i) => (i === index ? next : current)));
  const change = (row: number, key: keyof Target, n: number | null) =>
    update({
      ...entry,
      sets: entry.sets.map((current, i) =>
        i === row ? { ...current, [key]: n } : current,
      ),
    });
  return (
    <fieldset
      disabled={disabled}
      className="exercise-targets flex min-h-0 flex-1 flex-col"
    >
      <div className="selected-exercise-heading">
        <h3>{exercise?.name || "动作目标"}</h3>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="动作上移"
            disabled={index === 0}
            onClick={() => {
              onChange(move(value, index, -1));
              setActive(index - 1);
            }}
          >
            <ChevronUp aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="动作下移"
            disabled={index === value.length - 1}
            onClick={() => {
              onChange(move(value, index, 1));
              setActive(index + 1);
            }}
          >
            <ChevronDown aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="移除动作"
            onClick={() => {
              onChange(value.filter((_, i) => i !== index));
              setActive(Math.max(0, index - 1));
            }}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="template-set-scroll">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>组</TableHead>
              {exercise?.measureKind === "weighted_reps" && (
                <TableHead>重量 kg</TableHead>
              )}
              <TableHead>
                {exercise?.measureKind === "timed" ? "时长 秒" : "次数"}
              </TableHead>
              <TableHead>休息 秒</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {entry?.sets.map((set, i) => (
              <TableRow key={i}>
                <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                {exercise?.measureKind === "weighted_reps" && (
                  <TableCell>
                    <TargetInput
                      label={"第" + (i + 1) + "组重量"}
                      value={set.kg}
                      onChange={(n) => change(i, "kg", n)}
                    />
                  </TableCell>
                )}
                <TableCell>
                  <TargetInput
                    label={
                      "第" +
                      (i + 1) +
                      "组" +
                      (exercise?.measureKind === "timed" ? "时长" : "次数")
                    }
                    value={
                      exercise?.measureKind === "timed" ? set.seconds : set.reps
                    }
                    onChange={(n) =>
                      change(
                        i,
                        exercise?.measureKind === "timed" ? "seconds" : "reps",
                        n,
                      )
                    }
                  />
                </TableCell>
                <TableCell>
                  <TargetInput
                    label={"第" + (i + 1) + "组休息"}
                    value={set.restSeconds}
                    onChange={(n) => change(i, "restSeconds", n ?? 0)}
                  />
                </TableCell>
                <TableCell>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={"移除第" + (i + 1) + "组"}
                    onClick={() =>
                      entry &&
                      update({
                        ...entry,
                        sets: entry.sets.filter((_, n) => n !== i),
                      })
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="template-add-set"
        disabled={(entry?.sets.length || 0) >= 50}
        onClick={() =>
          entry &&
          update({
            ...entry,
            sets: [...entry.sets, { ...(entry.sets.at(-1) || emptyTarget()) }],
          })
        }
      >
        <Plus aria-hidden="true" />
        添加一组
      </Button>
    </fieldset>
  );
}
function TargetInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (n: number | null) => void;
}) {
  return (
    <Input
      aria-label={label}
      type="number"
      min={0}
      step="any"
      className="w-full min-w-16 bg-white"
      value={value ?? ""}
      onChange={(e) =>
        onChange(e.target.value === "" ? null : e.target.valueAsNumber)
      }
    />
  );
}
