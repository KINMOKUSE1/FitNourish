import { StudentNutrition } from "../student/StudentNutrition";
import { CoachNutritionDay } from "../coach/NutritionDay";
import { MealSummary } from "../coach/MealSummary";
import { Utensils } from "lucide-react";
import { Progress } from "../../preview/ui/progress";
import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useLoaderData,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router";
import { api, type Identity } from "../api";
import {
  checked,
  ApiFailure,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { Button, Input } from "../ui";
import { businessToday } from "../plans/types";
import {
  foodStates,
  formatted,
  nutrientLabels,
} from "../plans/nutrition-types";
import { MealEditor } from "./MealEditor";
import { nutritionDayQuery } from "./queries";
import type { MealEditorState, MealRecord, Nutrients } from "./types";
import { RecordDiscussion } from "../messages/Entry";

function Amounts({ values }: { values: Nutrients }) {
  return (
    <p>
      蛋白质 {formatted(values.proteinG)} g · 脂肪 {formatted(values.fatG)} g ·
      碳水 {formatted(values.carbohydrateG)} g
    </p>
  );
}
function ActualMeal({ record }: { record: MealRecord }) {
  return (
    <section id={`meal-${record.id}`}>
      <p>
        {record.status === "not_eaten" ? "明确未进食（计零）" : "本餐实际摄入"}
        ：{formatted(record.actual.energyKcal, true)} kcal
      </p>
      <Amounts values={record.actual} />
      {record.status === "recorded" && (
        <ul>
          {record.items.map((item) => (
            <li key={item.id}>
              {item.name}（{foodStates[item.state]}）· {item.grams} g ·{" "}
              {formatted(item.actual.energyKcal, true)} kcal
            </li>
          ))}
        </ul>
      )}
      {record.canDiscuss && <RecordDiscussion kind="meal" id={record.id} />}
    </section>
  );
}

export function NutritionDayPage() {
  const me = useLoaderData<Identity>();
  return me.role === "student" ? <StudentNutrition /> : <ExistingNutritionDayPage />;
}
function ExistingNutritionDayPage() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params] = useSearchParams();
  const day = params.get("day") ?? businessToday();
  const relation = params.get("relationshipId") ?? undefined;
  return (
    <DayContent
      key={`${me.id}:${studentId}:${day}:${relation ?? "self"}`}
      studentId={studentId}
      day={day}
      relationshipId={relation}
    />
  );
}
function DayContent({
  studentId,
  day,
  relationshipId,
}: {
  studentId: string;
  day: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const { hash } = useLocation();
  const editable = me.role === "student" && studentId === me.id;
  const cache = useQueryClient();
  const [, setParams] = useSearchParams();
  const options = nutritionDayQuery(me.id, studentId, day, relationshipId);
  const query = useQuery({ ...options, refetchOnMount: false });
  useRefreshOnFocus(query.refetch);
  useEffect(() => {
    if (editable && query.data && hash.startsWith("#meal-")) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
    }
  }, [editable, query.data, hash]);
  const [editor, setEditor] = useState<MealEditorState>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const requestKey = useRequestKey();
  const mealIds = useRef(new Map<string, string>());
  const saved = async () => {
    await query.refetch({ throwOnError: true });
    await cache.invalidateQueries({ queryKey: ["calendar", me.id] });
    setEditor(undefined);
  };
  const mutate = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
      await saved();
      requestKey.resetKey();
    } catch (reason) {
      setError(reason);
      if (
        reason instanceof ApiFailure &&
        ["REVISION_CONFLICT", "DAY_CHANGED"].includes(reason.code)
      )
        await query.refetch();
    } finally {
      setBusy(false);
    }
  };
  const remove = (record: MealRecord) => {
    if (
      !window.confirm(
        "删除这餐误录？摄入将从汇总移除，并需要重新确认当天记录。",
      )
    )
      return;
    void mutate(() =>
      api
        .DELETE("/api/v1/meals/{mealId}", {
          params: {
            path: { mealId: record.id },
            query: { revision: record.revision },
            header: {
              "X-FitNourish-Request": "web",
              "Idempotency-Key": requestKey.keyFor({
                action: "delete",
                id: record.id,
                revision: record.revision,
              }),
            },
          },
        })
        .then(checked),
    );
  };
  const latestRevision = editor?.slot
    ? query.data?.plannedMeals.find(
        (item) => item.slot.id === editor.slot?.slot.id,
      )?.revision
    : editor?.record
      ? query.data?.additionalRecords.find(
          (record) => record.id === editor.record?.id,
        )?.revision
      : 0;
  if (!editable)
    return (
      <CoachNutritionDay
        key={day}
        data={isAccessFailure(query.error) ? undefined : query.data}
        error={query.error ?? error}
        day={day}
        studentId={studentId}
        relationshipId={relationshipId}
        focusMeal={hash.replace("#meal-", "")}
        onDay={(value) =>
          setParams((previous) => {
            previous.set("day", value);
            return previous;
          })
        }
      />
    );
  return (
    <section
      className={editable ? "card home" : "card home nutrition-workspace"}
    >
      <h1>实际饮食与每日汇总</h1>
      {editable && (
        <p>
          <Link
            to={
              editable
                ? "/student"
                : `/coach/students/${studentId}/profile?relationshipId=${relationshipId ?? ""}`
            }
          >
            返回{editable ? "首页" : "学员档案"}
          </Link>
          {editable && (
            <>
              {" "}
              · <Link to="/student/calendar">返回日历</Link>
            </>
          )}
        </p>
      )}
      <Input
        id="nutrition-record-day"
        label="查看饮食日期"
        type="date"
        value={day}
        onChange={(e) => {
          if (
            !e.target.value ||
            (editor && !window.confirm("切换日期会放弃未保存输入，继续？"))
          )
            return;
          setParams((previous) => {
            previous.set("day", e.target.value);
            return previous;
          });
        }}
      />
      <ErrorNotice error={query.error ?? error} />
      {(editable || !!query.error) && (
        <Button
          disabled={busy || query.isFetching}
          onClick={() => void query.refetch()}
        >
          刷新每日汇总
        </Button>
      )}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {!editable ? (
            <>
              {!query.data.actual && !query.data.targets ? (
                <div className="nutrition-empty">
                  <Utensils size={32} aria-hidden="true" />
                  <strong>当天尚无饮食记录</strong>
                  <Link
                    to={`/coach/students/${studentId}/plans?relationshipId=${relationshipId || ""}`}
                  >
                    查看营养安排 ↗
                  </Link>
                </div>
              ) : (
                <div className="nutrient-grid">
                  {(Object.keys(nutrientLabels) as (keyof Nutrients)[]).map(
                    (key) => {
                      const { actual, targets, difference } = query.data!;
                      const energy = key === "energyKcal";
                      const amount = (v?: Nutrients | null) =>
                        v
                          ? formatted(v[key], energy) +
                            (energy ? " kcal" : " g")
                          : "—";
                      return (
                        <section className="panel" key={key}>
                          <h3>{nutrientLabels[key]}</h3>
                          <strong>{actual ? amount(actual) : "—"}</strong>
                          <Progress
                            value={
                              actual && targets && targets[key] > 0
                                ? Math.min(
                                    100,
                                    (actual[key] / targets[key]) * 100,
                                  )
                                : 0
                            }
                            aria-label={nutrientLabels[key] + "目标完成比例"}
                            className="my-4 h-1.5"
                          />
                          <p>
                            目标 {amount(targets)}
                            {difference && (
                              <span className="ml-2 text-xs">
                                {" "}
                                · {difference[key] > 0 ? "+" : ""}
                                {formatted(difference[key], energy)}
                              </span>
                            )}
                          </p>
                        </section>
                      );
                    },
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              {query.data.targets ? (
                <section>
                  <h2>当日营养目标</h2>
                  <p>
                    目标：{formatted(query.data.targets.energyKcal, true)} kcal
                  </p>
                  <Amounts values={query.data.targets} />
                </section>
              ) : (
                <p>此日期没有可见的营养目标，仍可记录个人饮食。</p>
              )}
              <h2>已记录的实际摄入</h2>
              {query.data.actual ? (
                <>
                  <p>
                    已记录摄入：{formatted(query.data.actual.energyKcal, true)}{" "}
                    kcal
                  </p>
                  <Amounts values={query.data.actual} />
                </>
              ) : (
                <p>尚无实际摄入记录，不能按零计算。</p>
              )}
              {query.data.difference && (
                <div>
                  {(Object.keys(nutrientLabels) as (keyof Nutrients)[]).map(
                    (key) => (
                      <p key={key}>
                        {nutrientLabels[key]}实际减目标：
                        {formatted(
                          query.data!.difference![key],
                          key === "energyKcal",
                        )}
                      </p>
                    ),
                  )}
                </div>
              )}
            </>
          )}
          {editable ? (
            <p>
              {query.data.confirmed
                ? "当日记录已确认齐全（不代表营养达标）。"
                : query.data.missingMealIds.length
                  ? `仍有 ${query.data.missingMealIds.length} 个计划餐次未记录。`
                  : query.data.canConfirm
                    ? editable
                      ? "所有计划餐次已处理，请确认当天记录。"
                      : "所有计划餐次已处理，等待学员确认。"
                    : "没有应记录餐次，不计算记录完整率。"}
            </p>
          ) : (
            query.data.targets && (
              <div className="nutrition-status">
                {query.data.confirmed
                  ? "✓ 当日记录已确认"
                  : query.data.missingMealIds.length
                    ? query.data.missingMealIds.length + " 餐待记录"
                    : query.data.canConfirm
                      ? "等待确认"
                      : ""}
              </div>
            )
          )}
          {editable && query.data.canConfirm && !query.data.confirmed && (
            <Button
              disabled={busy || Boolean(editor)}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                try {
                  const result = checked(
                    await api.PUT(
                      "/api/v1/me/nutrition-days/{day}/confirmation",
                      {
                        params: {
                          path: { day },
                          header: { "X-FitNourish-Request": "web" },
                        },
                        body: { basis: query.data!.basis },
                      },
                    ),
                  );
                  cache.setQueryData(options.queryKey, result);
                } catch (reason) {
                  setError(reason);
                  if (
                    reason instanceof ApiFailure &&
                    ["REVISION_CONFLICT", "DAY_CHANGED"].includes(reason.code)
                  )
                    await query.refetch();
                } finally {
                  setBusy(false);
                }
              }}
            >
              确认当日记录齐全
            </Button>
          )}
          {!editable ? (
            <div className="meal-summary-list">
              {query.data.plannedMeals.map((slot) => (
                <MealSummary
                  key={slot.slot.id}
                  slot={slot.slot}
                  record={slot.record}
                />
              ))}
            </div>
          ) : (
            query.data.plannedMeals.map((slot) => (
              <article className="plan-exercise" key={slot.slot.id} id={!slot.record ? `meal-${slot.slot.id}` : undefined}>
                <h2>{slot.slot.name}</h2>
                <p>
                  本餐计划：{formatted(slot.slot.planned.energyKcal, true)} kcal
                </p>
                {slot.record ? (
                  <ActualMeal record={slot.record} />
                ) : (
                  <p>本餐未记录，实际摄入缺失。</p>
                )}
                {editable && (
                  <div className="actions">
                    <Button
                      disabled={busy || Boolean(editor)}
                      onClick={() =>
                        setEditor({ slot, record: slot.record ?? undefined })
                      }
                    >
                      {slot.record ? "修改这餐记录" : "记录本餐"}
                    </Button>
                    <Button
                      disabled={
                        busy ||
                        Boolean(editor) ||
                        slot.record?.status === "not_eaten"
                      }
                      onClick={() => {
                        if (
                          slot.record &&
                          !window.confirm(
                            "标记未进食会清除这餐已记录食物，继续？",
                          )
                        )
                          return;
                        void mutate(async () => {
                          const id =
                            slot.recordId ??
                            mealIds.current.get(slot.slot.id) ??
                            crypto.randomUUID();
                          mealIds.current.set(slot.slot.id, id);
                          const body = {
                            revision: slot.revision,
                            mealSlotId: slot.slot.id,
                            eatenOn: day,
                            name: slot.slot.name,
                            status: "not_eaten" as const,
                            items: [],
                          };
                          checked(
                            await api.PUT("/api/v1/meals/{mealId}", {
                              params: {
                                path: { mealId: id },
                                header: {
                                  "X-FitNourish-Request": "web",
                                  "Idempotency-Key": requestKey.keyFor({
                                    id,
                                    ...body,
                                  }),
                                },
                              },
                              body,
                            }),
                          );
                        });
                      }}
                    >
                      标记未进食
                    </Button>
                    {slot.record && (
                      <Button
                        disabled={busy || Boolean(editor)}
                        onClick={() => remove(slot.record!)}
                      >
                        删除这餐记录
                      </Button>
                    )}
                  </div>
                )}
              </article>
            ))
          )}
          {(editable || query.data.additionalRecords.length > 0) && (
            <h2>其他实际饮食</h2>
          )}
          {!editable ? (
            <div className="meal-summary-list">
              {query.data.additionalRecords.map((record) => (
                <MealSummary key={record.id} record={record} />
              ))}
            </div>
          ) : (
            query.data.additionalRecords.map((record) => (
              <article key={record.id}>
                <h3>{record.name}</h3>
                <ActualMeal record={record} />
                {editable && (
                  <div className="actions">
                    <Button
                      disabled={busy || Boolean(editor)}
                      onClick={() => setEditor({ record })}
                    >
                      修改加餐记录
                    </Button>
                    <Button
                      disabled={busy || Boolean(editor)}
                      onClick={() => remove(record)}
                    >
                      删除加餐记录
                    </Button>
                  </div>
                )}
              </article>
            ))
          )}
          {editable && (
            <Button
              disabled={busy || Boolean(editor) || day > businessToday()}
              onClick={() => setEditor({})}
            >
              记录加餐
            </Button>
          )}
          {editable && editor && (
            <MealEditor
              initial={editor}
              day={day}
              latestRevision={latestRevision}
              saved={saved}
              reload={query.refetch}
              cancel={() => {
                setEditor(undefined);
                void query.refetch();
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
