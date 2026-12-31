import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import { api, type Identity } from "./api";
import { Button, Input } from "./ui";
import {
  checked,
  ErrorNotice,
  useRefreshOnFocus,
  isAccessFailure,
} from "./requests";
import { ExerciseEditor } from "./library/ExerciseEditor";
import { FoodEditor } from "./library/FoodEditor";
import { kinds, states, type Item, type Kind } from "./library/types";
type Page = { items: Item[]; nextCursor: string | null };
function focusEditor(element: HTMLDivElement | null) {
  element?.scrollIntoView?.({ block: "start" });
}
function Details({ item }: { item: Item }) {
  return (
    <>
      {"measureKind" in item ? (
        <>
          <p>
            {item.bodyPart} · {item.equipment} · {kinds[item.measureKind]}
          </p>
          <p>{item.instructions}</p>
        </>
      ) : (
        <>
          <p>
            {item.category} · {states[item.state]} · 每 100 g
          </p>
          <dl className="food-values">
            {[
              ["热量", item.energyKcal, "kcal"],
              ["蛋白质", item.proteinG, "g"],
              ["脂肪", item.fatG, "g"],
              ["碳水", item.carbohydrateG, "g"],
            ].map(([key, val, unit]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>
                  {val} <small>{unit}</small>
                </dd>
              </div>
            ))}
          </dl>
          <p>来源：{item.source}</p>
        </>
      )}
      {item.isDemo && <small className="example-note">自编教学示例</small>}
    </>
  );
}
export function LibraryPage({ kind }: { kind: Kind }) {
  const me = useLoaderData<Identity>();
  return <LibraryContent key={`${me.id}:${kind}`} kind={kind} />;
}
function LibraryContent({ kind }: { kind: Kind }) {
  const me = useLoaderData<Identity>();
  const admin = me.role === "admin";
  const cache = useQueryClient();
  const [filters, setFilters] = useState({ search: "", first: "", second: "" });
  const [editing, setEditing] = useState<Item>();
  const [editor, setEditor] = useState(false);
  const [history, setHistory] = useState<Item>();
  const prefix = ["library", me.id, kind, admin];
  const query = useInfiniteQuery({
    queryKey: [...prefix, filters],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<Page> => {
      const common = { search: filters.search, cursor: pageParam ?? undefined };
      if (kind === "exercises")
        return checked(
          await api.GET(
            admin
              ? "/api/v1/admin/library/exercises"
              : "/api/v1/library/exercises",
            {
              params: {
                query: {
                  ...common,
                  bodyPart: filters.first,
                  equipment: filters.second,
                },
              },
            },
          ),
        );
      return checked(
        await api.GET(
          admin ? "/api/v1/admin/library/foods" : "/api/v1/library/foods",
          {
            params: {
              query: {
                ...common,
                category: filters.first,
                state: filters.second,
              },
            },
          },
        ),
      );
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  useRefreshOnFocus(query.refetch);
  const currentEditing =
    query.data?.pages
      .flatMap((page) => page.items)
      .find((item) => item.id === editing?.id) ?? editing;
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: prefix });
  };
  return (
    <section className="card home">
      <h1>
        {admin ? "管理" : "浏览"}
        {kind === "exercises" ? "动作库" : "食物库"}
      </h1>
      <p>
        <Link to={`/${me.role}`}>返回首页</Link> ·{" "}
        <Link
          to={`/${me.role}/library/${kind === "exercises" ? "foods" : "exercises"}`}
        >
          切换到{kind === "exercises" ? "食物库" : "动作库"}
        </Link>
      </p>
      <p>
        {admin
          ? "修改和停用均保存新版本。停用后不可用于新选择，历史版本继续保留。"
          : "仅展示供新选择使用的条目。动作组数、休息和食物份量由具体安排决定。"}
      </p>
      <form
        className="library-filters"
        onReset={() => setFilters({ search: "", first: "", second: "" })}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setFilters({
            search: String(form.get("search") ?? ""),
            first: String(form.get("first") ?? ""),
            second: String(form.get("second") ?? ""),
          });
        }}
      >
        <Input
          id="library-search"
          label="名称搜索"
          name="search"
          maxLength={200}
        />
        <Input
          id="library-first"
          label={kind === "exercises" ? "部位筛选" : "分类筛选"}
          name="first"
          maxLength={200}
        />
        {kind === "exercises" ? (
          <Input
            id="library-second"
            label="器械筛选"
            name="second"
            maxLength={200}
          />
        ) : (
          <div className="field">
            <label htmlFor="library-second">状态筛选</label>
            <select id="library-second" name="second">
              <option value="">全部状态</option>
              {Object.entries(states).map(([key, text]) => (
                <option key={key} value={key}>
                  {text}
                </option>
              ))}
            </select>
          </div>
        )}
        <Button className="secondary">搜索与筛选</Button>
        <Button type="reset" className="quiet">
          清空筛选
        </Button>
      </form>
      <ErrorNotice error={query.error} />
      {query.error && (
        <Button
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          重试载入公共库
        </Button>
      )}
      {query.isPending && <p role="status">正在载入公共库…</p>}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {admin && (
            <Button
              onClick={() => {
                setEditing(undefined);
                setEditor(true);
              }}
            >
              新增{kind === "exercises" ? "动作" : "食物"}
            </Button>
          )}
          {query.data.pages.every((page) => page.items.length === 0) && (
            <p>没有符合条件的条目。</p>
          )}
          <p aria-live="polite" className="catalog-results">
            已载入 {query.data.pages.reduce((n, p) => n + p.items.length, 0)} 项
            {query.hasNextPage && " · 下方可继续载入"}
            {Object.values(filters)
              .filter(Boolean)
              .map((v, i) => (
                <b key={i}> · {v}</b>
              ))}
          </p>
          <div className={"catalog " + kind}>
            {query.data.pages
              .flatMap((page) => page.items)
              .map((item) => (
                <article key={item.id}>
                  <h2>{item.name}</h2>
                  <p>
                    当前版本 {item.revision} ·{" "}
                    {item.enabled ? "可用于新选择" : "已停用"}
                  </p>
                  <Details item={item} />
                  <div className="actions">
                    {admin && (
                      <Button
                        onClick={() => {
                          setEditing(item);
                          setEditor(true);
                        }}
                      >
                        编辑
                      </Button>
                    )}
                    <Button
                      className="secondary"
                      onClick={() => setHistory(item)}
                    >
                      版本历史
                    </Button>
                  </div>
                </article>
              ))}
          </div>
          {query.hasNextPage && (
            <Button
              className="secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              载入更多条目
            </Button>
          )}
          {editor && admin && (
            <div className="resource-editor" ref={focusEditor}>
              <Button className="secondary" onClick={() => setEditor(false)}>
                关闭编辑
              </Button>
              {kind === "exercises" ? (
                <ExerciseEditor
                  key={editing?.id ?? "new"}
                  item={
                    currentEditing && "measureKind" in currentEditing
                      ? currentEditing
                      : undefined
                  }
                  saved={refresh}
                />
              ) : (
                <FoodEditor
                  key={editing?.id ?? "new"}
                  item={
                    currentEditing && "state" in currentEditing
                      ? currentEditing
                      : undefined
                  }
                  saved={refresh}
                />
              )}
            </div>
          )}
          {history && (
            <div className="resource-editor" ref={focusEditor}>
              <History
                key={history.id}
                item={history}
                kind={kind}
                close={() => setHistory(undefined)}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
function History({
  item,
  kind,
  close,
}: {
  item: Item;
  kind: Kind;
  close: () => void;
}) {
  const me = useLoaderData<Identity>();
  const query = useInfiniteQuery({
    queryKey: ["library-versions", me.id, kind, item.id],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<Page> =>
      kind === "exercises"
        ? checked(
            await api.GET("/api/v1/library/exercises/{exerciseId}/versions", {
              params: {
                path: { exerciseId: item.id },
                query: { cursor: pageParam ?? undefined },
              },
            }),
          )
        : checked(
            await api.GET("/api/v1/library/foods/{foodId}/versions", {
              params: {
                path: { foodId: item.id },
                query: { cursor: pageParam ?? undefined },
              },
            }),
          ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  return (
    <aside aria-label="条目版本历史">
      <h2>{item.name}的版本历史</h2>
      <ErrorNotice error={query.error} />
      {!query.error &&
        query.data?.pages
          .flatMap((page) => page.items)
          .sort((a, b) => b.revision - a.revision)
          .map((version) => (
            <article key={version.versionId}>
              <h3>版本 {version.revision}</h3>
              <p>
                {new Date(version.createdAt).toLocaleString()} ·{" "}
                {version.enabled ? "当时启用" : "当时停用"}
              </p>
              <Details item={version} />
            </article>
          ))}
      {query.hasNextPage && (
        <Button
          className="secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          更多历史版本
        </Button>
      )}
      <Button className="secondary" onClick={close}>
        关闭历史
      </Button>
    </aside>
  );
}
