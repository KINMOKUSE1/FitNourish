import { Fuel } from "../Pulse";
import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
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
  const editable = me.role === "student" && studentId === me.id;
  const cache = useQueryClient();
  const [, setParams] = useSearchParams();
  const options = nutritionDayQuery(me.id, studentId, day, relationshipId);
  const query = useQuery({ ...options, refetchOnMount: false });
  useRefreshOnFocus(query.refetch);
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
  return (
    <section className="card home food-day">
      <h1>实际饮食与每日汇总</h1>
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
      <div className="date-tools">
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
        <Button
          className="secondary"
          disabled={busy || query.isFetching}
          onClick={() => void query.refetch()}
        >
          刷新每日汇总
        </Button>
      </div>
      {!isAccessFailure(query.error) && query.data && (
        <>
          <div className="food-split">
            <div>
              <Fuel data={query.data} />
              {!query.data.targets && (
                <p>此日期没有可见的营养目标，仍可记录个人饮食。</p>
              )}
              {query.data.actual ? (
                <p>
                  已记录摄入：{formatted(query.data.actual.energyKcal, true)}{" "}
                  kcal
                </p>
              ) : (
                <p>尚无实际摄入记录，不能按零计算。</p>
              )}
              {query.data.difference && (
                <details>
                  <summary>营养素与目标差值</summary>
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
                </details>
              )}
              <p>
                {query.data.confirmed
                  ? "当日记录已确认齐全（不代表营养达标）。"
                  : query.data.missingMealIds.length
                    ? `仍有 ${query.data.missingMealIds.length} 个计划餐次未记录。`
                    : query.data.canConfirm
                      ? "所有计划餐次已处理，请确认当天记录。"
                      : "没有应记录餐次，不计算记录完整率。"}
              </p>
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
                        ["REVISION_CONFLICT", "DAY_CHANGED"].includes(
                          reason.code,
                        )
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
            </div>
            <div>
              {" "}
              {editable && editor && (
                <MealEditor
                  target={query.data.targets?.energyKcal}
                  total={query.data.actual?.energyKcal ?? 0}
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
              {query.data.plannedMeals.length > 1 && !editor && (
                <nav className="slot-nav" aria-label="跳转到餐次">
                  {query.data.plannedMeals.map((m) => (
                    <a key={m.slot.id} href={"#slot-" + m.slot.id}>
                      {m.slot.name} · {m.record ? "已记" : "未记"}
                    </a>
                  ))}
                </nav>
              )}
              {query.data.plannedMeals.map((slot) => (
                <article
                  id={"slot-" + slot.slot.id}
                  className="plan-exercise"
                  key={slot.slot.id}
                >
                  <h2>{slot.slot.name}</h2>
                  <p>
                    本餐计划：{formatted(slot.slot.planned.energyKcal, true)}{" "}
                    kcal（不计为实际）
                  </p>
                  <div className="foods">
                    {slot.slot.items.map((item, i) => (
                      <span key={i}>
                        {item.name} · {item.grams} g
                      </span>
                    ))}
                  </div>
                  {slot.record ? (
                    <ActualMeal record={slot.record} />
                  ) : (
                    <p>本餐未记录，实际摄入缺失。</p>
                  )}
                  {editable && (
                    <div className="actions">
                      <Button
                        disabled={
                          busy || Boolean(editor) || day > businessToday()
                        }
                        onClick={() =>
                          setEditor({ slot, record: slot.record ?? undefined })
                        }
                      >
                        {slot.record ? "修改这餐记录" : "记录本餐"}
                      </Button>
                      <Button
                        className="secondary"
                        disabled={
                          busy ||
                          Boolean(editor) ||
                          day > businessToday() ||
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
                          className="danger"
                          disabled={busy || Boolean(editor)}
                          onClick={() => remove(slot.record!)}
                        >
                          删除这餐记录
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              ))}
              <h2>其他实际饮食</h2>
              {query.data.additionalRecords.map((record) => (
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
                        className="danger"
                        disabled={busy || Boolean(editor)}
                        onClick={() => remove(record)}
                      >
                        删除加餐记录
                      </Button>
                    </div>
                  )}
                </article>
              ))}
              {editable && (
                <Button
                  disabled={busy || Boolean(editor) || day > businessToday()}
                  onClick={() => setEditor({})}
                >
                  记录加餐
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
