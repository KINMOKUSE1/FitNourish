import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { Check, ChevronRight, Dumbbell, Plus, Search } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { catalogQuery, emptyCatalogFilters } from "../library/queries";
import { kinds, type Exercise } from "../library/types";
import { ExercisePicture } from "./ExercisePicture";
type Props = { close: () => void } & (
  | {
      mode: "filter";
      selected?: string;
      history: { id: string; name: string }[];
      select: (exercise: { id: string; name: string } | null) => void;
    }
  | { mode: "add"; selected: string[]; select: (exercise: Exercise) => void }
);
export function StudentExercisePicker(props: Props) {
  const me = useLoaderData<Identity>(),
    [draft, setDraft] = useState(""),
    [search, setSearch] = useState("");
  const query = useInfiniteQuery(
    catalogQuery(me.id, "exercises", { ...emptyCatalogFilters, search }),
  );
  useRefreshOnFocus(query.refetch);
  const denied = isAccessFailure(query.error),
    items = denied
      ? []
      : (query.data?.pages
          .flatMap((p) => p.items)
          .filter((i): i is Exercise => "measureKind" in i) ?? []);
  const count = props.mode === "add" ? props.selected.length : 0;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) props.close();
      }}
    >
      <SheetContent
        side="bottom"
        className="student-sheet h-[90dvh] gap-0 rounded-t-3xl"
      >
        <SheetHeader>
          <SheetTitle>
            {props.mode === "filter" ? "按动作查记录" : "添加训练动作"}
          </SheetTitle>
          <SheetDescription>
            {props.mode === "filter"
              ? "选择动作，查看包含它的实际训练"
              : "选择动作后，在训练准备页调整组数"}
          </SheetDescription>
        </SheetHeader>
        <form
          className="student-picker-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(draft.trim());
          }}
        >
          <Search size={18} />
          <Input
            className="h-11 text-base md:text-base"
            aria-label="搜索动作"
            value={draft}
            placeholder="搜索动作名称"
            maxLength={200}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button variant="outline">搜索</Button>
        </form>
        <div className="student-exercise-picker-body">
          <ErrorNotice error={query.error} />
          {query.error && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void query.refetch()}
            >
              重新加载
            </Button>
          )}
          {props.mode === "filter" && (
            <button
              type="button"
              className="student-picker-all"
              onClick={() => props.select(null)}
            >
              <Dumbbell size={21} />
              <span>全部动作</span>
              {!props.selected ? (
                <Check size={17} />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          )}
          {props.mode === "filter" &&
            props.history.some((item) => item.name.includes(search)) && (
              <div className="student-picker-history">
                <h3>已加载记录中的动作</h3>
                <div>
                  {props.history
                    .filter((item) => item.name.includes(search))
                    .map((item) => (
                      <Button
                        type="button"
                        variant="outline"
                        key={item.id}
                        aria-pressed={props.selected === item.id}
                        onClick={() => props.select(item)}
                      >
                        {item.name}
                      </Button>
                    ))}
                </div>
              </div>
            )}
          {query.isPending && <Skeleton className="h-32 w-full rounded-xl" />}
          {items.map((item) => {
            const chosen =
              props.mode === "filter"
                ? props.selected === item.id
                : props.selected.includes(item.id);
            return (
              <button
                type="button"
                className="student-picker-exercise"
                key={item.id}
                disabled={props.mode === "add" && (chosen || count >= 30)}
                onClick={() => props.select(item)}
              >
                <ExercisePicture name={item.name} />
                <div>
                  <strong>{item.name}</strong>
                  <p>
                    {item.bodyPart} · {item.equipment}
                  </p>
                  <small>{kinds[item.measureKind]}</small>
                </div>
                {chosen ? (
                  <Check size={18} />
                ) : props.mode === "add" ? (
                  <Plus size={19} />
                ) : (
                  <ChevronRight size={17} />
                )}
              </button>
            );
          })}
          {!query.isPending &&
            !query.error &&
            !items.length &&
            !(
              props.mode === "filter" &&
              props.history.some((item) => item.name.includes(search))
            ) && (
              <p className="student-card-footnote">
                没有找到这个动作，试试更短的名称。
              </p>
            )}
          {query.hasNextPage && (
            <Button
              type="button"
              variant="outline"
              className="w-full my-4"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? "加载中…" : "加载更多动作"}
            </Button>
          )}
        </div>
        {props.mode === "add" && (
          <div className="student-sheet-action">
            <Button
              type="button"
              className="student-primary w-full"
              onClick={props.close}
            >
              完成选择 · 已添加{count}个动作
            </Button>
            {count >= 30 && (
              <p className="student-save-hint">一场最多添加30个动作</p>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
