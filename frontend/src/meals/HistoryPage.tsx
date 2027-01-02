import { StudentMealHistory } from "../student/StudentMealHistory";
import {CoachMealHistory} from "../coach/MealHistory";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import type { Identity } from "../api";
import { ErrorNotice, isAccessFailure, useRefreshOnFocus } from "../requests";
import { Button } from "../ui";
import { formatted } from "../plans/nutrition-types";
import { mealsQuery } from "./queries";
export function MealHistory() {
  const me = useLoaderData<Identity>();
  return me.role === "student" ? <StudentMealHistory /> : <ExistingMealHistory />;
}
function ExistingMealHistory() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params] = useSearchParams();
  const relationshipId = params.get("relationshipId") ?? undefined;
  const query = useInfiniteQuery({
    ...mealsQuery(me.id, studentId, relationshipId),
    refetchOnMount: false,
  });
  useRefreshOnFocus(query.refetch);
  const path = (day: string, id: string) =>
    me.role === "student"
      ? `/student/nutrition?day=${day}#meal-${id}`
      : `/coach/students/${studentId}/nutrition?day=${day}${relationshipId ? `&relationshipId=${relationshipId}` : ""}#meal-${id}`;
  if(me.role==="coach")return <CoachMealHistory records={isAccessFailure(query.error)?[]:query.data?.pages.flatMap(p=>p.items)||[]} error={query.error} pending={query.isPending} more={!!query.hasNextPage} onMore={()=>{void query.fetchNextPage()}} path={path}/>;
  return (
    <section className="card home">
      <h1>实际饮食历史</h1>
      <p>
        <Link
          to={
            me.role === "student"
              ? "/student/progress"
              : `/coach/students/${studentId}/progress${relationshipId ? `?relationshipId=${relationshipId}` : ""}`
          }
        >
          返回进度比较
        </Link>
      </p>
      <ErrorNotice error={query.error} />
      <Button onClick={() => void query.refetch()}>刷新饮食历史</Button>
      {!isAccessFailure(query.error) && query.data && (
        <>
          {query.data.pages.every((page) => page.items.length === 0) && (
            <p>暂无实际饮食记录。</p>
          )}
          <div className="library-results">
            {query.data.pages
              .flatMap((page) => page.items)
              .map((record) => (
                <article className="panel" key={record.id}>
                  <h2>{record.name}</h2>
                  <p>
                    {record.eatenOn} ·{" "}
                    {record.status === "not_eaten" ? "明确未进食" : "已记录"} ·{" "}
                    {formatted(record.actual.energyKcal, true)} kcal
                  </p>
                  <p>
                    蛋白质 {formatted(record.actual.proteinG)} g · 脂肪{" "}
                    {formatted(record.actual.fatG)} g · 碳水{" "}
                    {formatted(record.actual.carbohydrateG)} g
                  </p>
                  <ul>
                    {record.items.map((item) => (
                      <li key={item.id}>
                        {item.name} · {item.grams} g
                      </li>
                    ))}
                  </ul>
                  <Link to={path(record.eatenOn, record.id)}>查看当日记录</Link>
                </article>
              ))}
          </div>
        </>
      )}
      {query.hasNextPage && (
        <Button
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          载入更早饮食
        </Button>
      )}
    </section>
  );
}
