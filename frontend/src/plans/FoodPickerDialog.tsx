import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { Search, Plus, Utensils } from "lucide-react";
import { api, type Identity } from "../api";
import { checked, ErrorNotice } from "../requests";
import { assetFor } from "../library/LibraryBrowse";
import { foodStates, formatted, type Food } from "./nutrition-types";
import { Button } from "../../preview/ui/button";
import { Input as SearchInput } from "../../preview/ui/input";
import { ScrollArea } from "../../preview/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";

export function FoodPickerDialog({
  open,
  disabled,
  onOpenChange,
  onSelect,
  purpose = "plan",
}: {
  open: boolean;
  disabled: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (food: Food) => void;
  purpose?: "plan" | "actual";
}) {
  const me = useLoaderData<Identity>();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [state, setState] = useState("all");
  const query = useInfiniteQuery({
    queryKey: ["nutrition-food-picker", me.id, search, state],
    enabled: open,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      checked(
        await api.GET("/api/v1/library/foods", {
          signal,
          params: {
            query: {
              search,
              state: state === "all" ? undefined : state,
              cursor: pageParam ?? undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const choices = query.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          purpose === "actual"
            ? "student-dialog student-food-picker flex h-[min(720px,90dvh)] w-[calc(100%-1rem)] flex-col gap-3 p-4 sm:max-w-[480px]"
            : "desk nutrition-food-dialog flex h-[min(640px,85dvh)] w-[min(680px,95vw)] flex-col gap-4 p-5 sm:max-w-none"
        }
      >
        <DialogHeader>
          <DialogTitle>选择食物</DialogTitle>
          <DialogDescription>
            {purpose === "actual"
              ? "选择食物，再填写实际吃下的克数"
              : "选择后填写这一餐的计划份量"}
          </DialogDescription>
        </DialogHeader>
        <form
          className="nutrition-food-search"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setSearch(input.trim());
          }}
        >
          <SearchInput
            aria-label="搜索食物"
            placeholder="搜索食物名称…"
            value={input}
            maxLength={200}
            onChange={(e) => setInput(e.target.value)}
          />
          <Select value={state} onValueChange={setState}>
            <SelectTrigger aria-label="生熟状态" className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              {Object.entries(foodStates).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" variant="outline" aria-label="搜索">
            <Search />
          </Button>
        </form>
        <ScrollArea className="min-h-0 flex-1">
          <div className="nutrition-food-choices">
            <ErrorNotice error={query.error} />
            {query.isError && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void query.refetch()}
              >
                重新载入
              </Button>
            )}
            {query.isPending && <p>正在载入食物…</p>}
            {!query.isPending && !query.error && !choices.length && (
              <p>没有匹配的食物，试试其他关键词。</p>
            )}
            {choices.map((food) => {
              const image = assetFor(food.name)?.images[0];
              return (
                <Button
                  type="button"
                  variant="ghost"
                  key={food.versionId}
                  disabled={disabled}
                  className="h-auto w-full justify-start gap-3 px-2 py-3 text-left whitespace-normal"
                  onClick={() => onSelect(food)}
                >
                  <span className="nutrition-picker-thumb">
                    {image ? <img src={image} alt="" /> : <Utensils />}
                  </span>
                  <span className="nutrition-picker-caption">
                    <strong>
                      {food.name}
                      <small>{foodStates[food.state]}</small>
                    </strong>
                    <span>
                      {formatted(food.energyKcal, true)} kcal / 100 g · 蛋白质{" "}
                      {formatted(food.proteinG)} g
                    </span>
                  </span>
                  <Plus size={17} />
                </Button>
              );
            })}
            {query.hasNextPage && (
              <Button
                type="button"
                variant="ghost"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                载入更多食物
              </Button>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
