import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useLoaderData, useNavigate } from "react-router";
import { api, type Identity } from "../api";
import { checked, ErrorNotice, useRequestKey } from "../requests";
import { Button, Input } from "../ui";
import { businessToday } from "../plans/types";
import type { components } from "../api.generated";
type Exercise = components["schemas"]["ExerciseView"];
export function NewWorkout() {
  const me = useLoaderData<Identity>();
  const navigate = useNavigate();
  const [title, setTitle] = useState("自主训练");
  const [day, setDay] = useState(businessToday());
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState("");
  const [entries, setEntries] = useState<
    { key: string; exercise: Exercise; setCount: number }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const requestKey = useRequestKey();
  const query = useInfiniteQuery({
    queryKey: ["workout-picker", me.id, filter],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      checked(
        await api.GET("/api/v1/library/exercises", {
          params: {
            query: {
              search: filter || undefined,
              cursor: pageParam ?? undefined,
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const resources = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <section className="card home">
      <h1>自主训练</h1>
      <p>
        <Link to="/student/workouts">返回训练记录</Link>
      </p>
      <p>
        没有计划或没有教练也能记录。这些实际值计入个人历史，不抵扣任何计划任务。
      </p>
      <ErrorNotice error={error ?? query.error} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (entries.length === 0) return;
          setBusy(true);
          setError(undefined);
          try {
            const body = {
              slotId: null,
              performedOn: day,
              title,
              exercises: entries.map((entry) => ({
                exerciseVersionId: entry.exercise.versionId,
                setCount: entry.setCount,
              })),
            };
            const record = checked(
              await api.POST("/api/v1/workouts", {
                params: {
                  header: {
                    "X-FitNourish-Request": "web",
                    "Idempotency-Key": requestKey.keyFor(body),
                  },
                },
                body,
              }),
            );
            await navigate(`/student/workouts/${record.id}`);
          } catch (reason) {
            setError(reason);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="own-workout">
          <Input
            id="new-workout-title"
            label="训练名称"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            id="new-workout-day"
            label="实际训练日期"
            type="date"
            required
            max={businessToday()}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
          <div className="food-search">
            <Input
              id="new-workout-search"
              label="搜索动作名称"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              className="secondary"
              type="button"
              onClick={() => {
                setFilter(search.trim());
                setSelected("");
              }}
            >
              查询动作
            </Button>
          </div>
          <label htmlFor="new-workout-exercise">选择训练动作</label>
          <select
            id="new-workout-exercise"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">请选择</option>
            {resources.map((exercise) => (
              <option key={exercise.versionId} value={exercise.versionId}>
                {exercise.name} · {exercise.equipment}
              </option>
            ))}
          </select>
          {query.hasNextPage && (
            <Button
              className="secondary"
              type="button"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              载入更多动作
            </Button>
          )}
          <Button
            type="button"
            className="secondary"
            disabled={!selected || entries.length >= 30}
            onClick={() => {
              const exercise = resources.find(
                (item) => item.versionId === selected,
              );
              if (exercise) {
                setEntries([
                  ...entries,
                  { key: crypto.randomUUID(), exercise, setCount: 3 },
                ]);
                setSelected("");
              }
            }}
          >
            添加这个动作
          </Button>
          {entries.map((entry, index) => (
            <section key={entry.key}>
              <h2>
                {index + 1}. {entry.exercise.name}
              </h2>
              <Input
                id={`count-${entry.key}`}
                label="本次记录组数"
                type="number"
                required
                min={1}
                max={50}
                step={1}
                value={entry.setCount}
                onChange={(e) =>
                  setEntries(
                    entries.map((item) =>
                      item.key === entry.key
                        ? { ...item, setCount: Number(e.target.value) }
                        : item,
                    ),
                  )
                }
              />
              <Button
                className="danger"
                type="button"
                onClick={() =>
                  setEntries(entries.filter((item) => item.key !== entry.key))
                }
              >
                移除此动作
              </Button>
            </section>
          ))}
          <Button disabled={entries.length === 0}>
            {busy ? "正在建立记录…" : "开始自主训练"}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}
