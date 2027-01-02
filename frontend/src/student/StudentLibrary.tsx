import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import {
  ArrowLeft,
  ChevronRight,
  Dumbbell,
  Search,
  Utensils,
  X,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../preview/ui/select";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { catalogQuery, emptyCatalogFilters } from "../library/queries";
import { kinds, states, type Kind, type Item } from "../library/types";
import { LibraryPicture } from "./LibraryPicture";
import { StudentCatalogDetails } from "./StudentCatalogDetails";
import { metricNumber as n } from "./body-display";
export function StudentExerciseLibrary() {
  return <StudentLibrary key="exercises" kind="exercises" />;
}
export function StudentFoodLibrary() {
  return <StudentLibrary key="foods" kind="foods" />;
}
function StudentLibrary({ kind }: { kind: Kind }) {
  const me = useLoaderData<Identity>(),
    [params, setParams] = useSearchParams();
  const search = params.get("q")?.slice(0, 200) ?? "",
    state =
      kind === "foods" && Object.hasOwn(states, params.get("state") ?? "")
        ? params.get("state")!
        : "";
  const [draft, setDraft] = useState(search),
    [selected, setSelected] = useState<Item>();
  const filterKey = search + ":" + state;
  const [previousFilter, setPreviousFilter] = useState(filterKey);
  if (previousFilter !== filterKey) {
    setPreviousFilter(filterKey);
    setDraft(search);
    setSelected(undefined);
  }
  const query = useInfiniteQuery(
    catalogQuery(me.id, kind, {
      ...emptyCatalogFilters,
      search,
      second: state,
    }),
  );
  useRefreshOnFocus(query.refetch);
  const items = !isAccessFailure(query.error)
    ? (query.data?.pages.flatMap((p) => p.items) ?? [])
    : [];
  const Icon = kind === "exercises" ? Dumbbell : Utensils;
  const update = (q: string, s = state) => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (s) next.set("state", s);
    setSelected(undefined);
    setParams(next);
  };
  return (
    <div className={`student-library-page ${kind}`}>
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student" aria-label="返回今日">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>{kind === "exercises" ? "动作库" : "食物库"}</h1>
        <Button variant="ghost" size="icon" asChild>
          <Link
            to={`/student/library/${kind === "exercises" ? "foods" : "exercises"}`}
            aria-label={kind === "exercises" ? "浏览食物库" : "浏览动作库"}
          >
            {kind === "exercises" ? (
              <Utensils size={20} />
            ) : (
              <Dumbbell size={20} />
            )}
          </Link>
        </Button>
      </div>
      <form
        className="student-catalog-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          update(draft.trim());
        }}
      >
        <div>
          <Search size={18} />
          <Input
            className="h-11 text-base md:text-base"
            aria-label={kind === "exercises" ? "搜索动作名称" : "搜索食物名称"}
            placeholder={kind === "exercises" ? "搜索动作名称" : "搜索食物名称"}
            maxLength={200}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          {draft && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="清除搜索"
              onClick={() => {
                setDraft("");
                update("");
              }}
            >
              <X size={16} />
            </Button>
          )}
        </div>
        <Button type="submit" variant="outline">
          搜索
        </Button>
      </form>
      {kind === "foods" && (
        <div className="student-catalog-state">
          <span>食物状态</span>
          <Select
            value={state || "all"}
            onValueChange={(value) =>
              update(search, value === "all" ? "" : value)
            }
          >
            <SelectTrigger className="h-11 bg-white" aria-label="食物状态">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              {Object.entries(states).map(([value, label]) => (
                <SelectItem value={value} key={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="student-catalog-result" aria-live="polite">
        <span>
          {search
            ? `“${search}”的结果`
            : kind === "exercises"
              ? "认识动作，再开始训练"
              : "了解食物，安排每一餐"}
        </span>
        <small>
          {query.isFetching && !query.isFetchingNextPage
            ? "加载中…"
            : `${items.length}${query.hasNextPage ? "+" : ""} 项`}
        </small>
      </div>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载
        </Button>
      )}
      {query.isPending && (
        <div className="student-catalog-skeleton">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full rounded-2xl" />
          ))}
        </div>
      )}
      <div className="student-catalog-items">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="student-catalog-item"
            onClick={() => setSelected(item)}
          >
            <LibraryPicture
              name={item.name}
              kind={kind === "exercises" ? "exercise" : "food"}
              className="student-catalog-picture"
            />
            <div>
              <h2>{item.name}</h2>
              {"measureKind" in item ? (
                <>
                  <p>
                    {item.bodyPart} · {item.equipment}
                  </p>
                  <span>{kinds[item.measureKind]}</span>
                </>
              ) : (
                <>
                  <p>
                    {item.category} · {states[item.state]}
                  </p>
                  <strong>
                    {n(item.energyKcal)}
                    <small>kcal / 100g</small>
                  </strong>
                  <span>蛋白质 {n(item.proteinG)} g</span>
                </>
              )}
            </div>
            {"measureKind" in item && <ChevronRight size={18} />}
          </button>
        ))}
      </div>
      {!query.isPending && !query.error && !items.length && (
        <div className="student-catalog-empty">
          <Icon size={34} />
          <h2>{search || state ? "没有找到匹配的条目" : "内容正在准备中"}</h2>
          <p>
            {search || state
              ? "试试更短的名称，或清除筛选。"
              : "稍后再来看看。"}
          </p>
          {(search || state) && (
            <Button
              variant="outline"
              onClick={() => {
                setDraft("");
                update("", "");
              }}
            >
              查看全部
            </Button>
          )}
        </div>
      )}
      {query.hasNextPage && (
        <Button
          variant="outline"
          className="student-catalog-more w-full"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "正在加载…" : "加载更多"}
        </Button>
      )}
      {selected && !isAccessFailure(query.error) && (
        <StudentCatalogDetails
          key={selected.versionId}
          item={selected}
          close={() => setSelected(undefined)}
        />
      )}
    </div>
  );
}
