import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { ArrowLeft, ChevronRight, Utensils } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Skeleton } from "../../preview/ui/skeleton";
import type { Identity } from "../api";
import type { MealRecord } from "../meals/types";
import { mealsQuery } from "../meals/queries";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { businessToday } from "../plans/types";
import { LibraryPicture } from "./LibraryPicture";
import { nutrientNumber } from "./NutritionSummary";
export function StudentMealHistory() {
  const me = useLoaderData<Identity>(),
    [params] = useSearchParams(),
    day = params.get("day") ?? businessToday();
  const query = useInfiniteQuery({
    ...mealsQuery(me.id, me.id),
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  useRefreshOnFocus(query.refetch);
  const records = isAccessFailure(query.error)
    ? []
    : (query.data?.pages.flatMap((page) => page.items) ?? []);
  const grouped = new Map<string, MealRecord[]>();
  for (const record of records) {
    const group = grouped.get(record.eatenOn) ?? [];
    group.push(record);
    grouped.set(record.eatenOn, group);
  }
  const days = [...grouped.keys()].sort((a, b) => b.localeCompare(a));
  return (
    <section className="student-meal-history">
      <div className="student-diary-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to={`/student/nutrition?day=${day}`} aria-label="返回饮食日志">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>饮食记录</h1>
      </div>
      <p className="student-history-caption">
        {records.length
          ? `已加载 ${records.length} 餐，点开回看当天的记录`
          : "每一餐，慢慢记下来"}
      </p>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button variant="outline" onClick={() => void query.refetch()}>
          重新加载记录
        </Button>
      )}
      {query.isPending && (
        <>
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="mt-4 h-48 rounded-2xl" />
        </>
      )}
      {days.map((date) => (
        <section className="student-meal-history-day" key={date}>
          <h2>
            {Number(date.slice(5, 7))}月{Number(date.slice(8))}日
            <span>
              {date === businessToday()
                ? "今天"
                : new Intl.DateTimeFormat("zh-CN", {
                    weekday: "short",
                    timeZone: "Asia/Shanghai",
                  }).format(new Date(date + "T12:00:00+08:00"))}
            </span>
          </h2>
          <div>
            {grouped.get(date)!.map((record) => (
              <Link
                key={record.id}
                className="student-meal-history-row"
                to={`/student/nutrition?day=${date}#meal-${record.id}`}
              >
                <span className="student-meal-history-thumb">
                  {record.items.length ? (
                    <LibraryPicture
                      name={record.items[0].name}
                      kind="food"
                      className="student-food-picture"
                    />
                  ) : (
                    <Utensils size={22} />
                  )}
                </span>
                <div>
                  <strong>
                    {record.name}
                    <small>
                      {record.status === "not_eaten"
                        ? "未进食"
                        : `${record.items.length} 种食物`}
                    </small>
                  </strong>
                  <p>
                    {record.status === "not_eaten"
                      ? "本餐未进食"
                      : record.items
                          .map(
                            (item) =>
                              `${item.name} ${nutrientNumber(item.grams)}g`,
                          )
                          .join(" · ")}
                  </p>
                </div>
                <span>
                  {nutrientNumber(record.actual.energyKcal, true)}
                  <small>kcal</small>
                </span>
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
        </section>
      ))}
      {!query.isPending && !query.error && !records.length && (
        <div className="student-diary-empty">
          <Utensils size={29} />
          <h2>还没有饮食记录</h2>
          <p>从今天吃过的一餐开始。</p>
          <Button asChild className="student-primary">
            <Link to="/student/nutrition">去记一餐</Link>
          </Button>
        </div>
      )}
      {query.hasNextPage && (
        <Button
          className="student-meal-history-more"
          variant="outline"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "正在加载…" : "加载更早的记录"}
        </Button>
      )}
    </section>
  );
}
