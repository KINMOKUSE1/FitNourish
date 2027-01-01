import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLoaderData } from "react-router";
import type { Identity } from "../api";
import { profileQuery } from "../private-queries";
import {
  Sunrise,
  Sun,
  Moon,
  Utensils,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Progress } from "../../preview/ui/progress";
import { Badge } from "../../preview/ui/badge";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "../../preview/ui/table";
import type { RecordingDay } from "../meals/types";
import { formatted } from "../plans/nutrition-types";
import { addDays } from "../plans/types";
import { OpenConversation, RecordDiscussion } from "../messages/Entry";
import { ErrorNotice } from "../requests";
export function CoachNutritionDay({
  data,
  error,
  day,
  onDay,
  studentId,
  relationshipId,
  focusMeal,
}: {
  data?: RecordingDay;
  error: unknown;
  day: string;
  onDay: (d: string) => void;
  studentId: string;
  relationshipId?: string;
  focusMeal?: string;
}) {
  const [selection, select] = useState(focusMeal || "");
  useEffect(() => {
    select(focusMeal || "");
  }, [focusMeal]);
  const me = useLoaderData<Identity>();
  const profile = useQuery({
    ...profileQuery(me.id, studentId),
    enabled: !relationshipId,
  });
  const contactRelation =
    relationshipId ||
    (!profile.error ? profile.data?.relationshipId : undefined);
  const meals = data
    ? [
        ...data.plannedMeals.map((s) => ({
          id: s.slot.id,
          slot: s.slot,
          record: s.record,
          name: s.slot.name,
        })),
        ...data.additionalRecords.map((r) => ({
          id: r.id,
          slot: null,
          record: r,
          name: r.name,
        })),
      ]
    : [];
  const current =
    meals.find((m) => m.id === selection || m.record?.id === selection) ||
    meals[0];
  const actual = current?.record?.actual,
    planned = current?.slot?.planned;
  const foodItems =
    current?.record?.status === "recorded"
      ? current.record.items.map((f) => ({
          id: f.id,
          name: f.name,
          grams: f.grams,
          values: f.actual,
        }))
      : !current?.record
        ? current?.slot?.items.map((f) => ({
            id: f.id,
            name: f.name,
            grams: f.grams,
            values: f.planned,
          })) || []
        : [];
  const keys = [
    ["energyKcal", "能量", "kcal"],
    ["proteinG", "蛋白质", "g"],
    ["fatG", "脂肪", "g"],
    ["carbohydrateG", "碳水", "g"],
  ] as const;
  const icons = [Sunrise, Sun, Moon];
  return (
    <section className="nutrition-day-layout">
      <header className="nutrition-page-header">
        <h1>每日营养</h1>
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="前一天"
            onClick={() => onDay(addDays(day, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Input
            aria-label="查看饮食日期"
            type="date"
            value={day}
            className="w-40 bg-white"
            onChange={(e) => e.target.value && onDay(e.target.value)}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="后一天"
            onClick={() => onDay(addDays(day, 1))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
          {contactRelation && (
            <OpenConversation
              relationshipId={contactRelation}
              label="联系学员"
            />
          )}
        </div>
      </header>
      <ErrorNotice error={error} />
      {!data && !error && <p role="status">正在载入饮食…</p>}
      {data && !error && (
        <>
          <div className="daily-intake-band">
            {keys.map(([key, label, unit]) => {
              const actual = data.actual?.[key],
                target = data.targets?.[key];
              return (
                <section key={key}>
                  <span>{label}</span>
                  <div>
                    <strong>
                      {actual != null
                        ? formatted(actual, key === "energyKcal")
                        : "—"}
                    </strong>
                    <small>{unit}</small>
                  </div>
                  {actual != null && target != null && target > 0 && (
                    <Progress
                      aria-label={label + "目标比例"}
                      value={Math.min(100, (actual / target) * 100)}
                      className="h-1.5 mt-3"
                    />
                  )}
                  <p>
                    {target != null
                      ? "目标 " +
                        formatted(target, key === "energyKcal") +
                        " " +
                        unit
                      : "无目标"}
                  </p>
                </section>
              );
            })}
          </div>
          <div className="nutrition-section-heading">
            <h2>餐次</h2>
            <span>
              {data.confirmed ? (
                <>
                  <Check size={13} aria-hidden="true" />
                  当日已确认
                </>
              ) : data.missingMealIds.length ? (
                data.missingMealIds.length + " 餐待记录"
              ) : meals.length ? (
                "等待确认"
              ) : (
                "暂无安排"
              )}
            </span>
          </div>
          {meals.length ? (
            <div className="meal-workbench">
              <nav aria-label="选择餐次">
                {meals.map((m, i) => {
                  const Icon = icons[i % 3];
                  return (
                    <button
                      type="button"
                      key={m.id}
                      aria-pressed={current?.id === m.id}
                      onClick={() => select(m.id)}
                    >
                      <Icon size={19} aria-hidden="true" />
                      <span>
                        <strong>{m.name}</strong>
                        <small>
                          {m.record?.status === "not_eaten"
                            ? "未进食"
                            : m.record
                              ? formatted(m.record.actual.energyKcal, true) +
                                " kcal"
                              : "待记录"}
                        </small>
                      </span>
                      {m.record && (
                        <Check
                          size={13}
                          aria-label="已记录"
                          className="ml-auto"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>
              <article className="meal-focus">
                <header>
                  <div>
                    <h2>{current?.name}</h2>
                    <Badge variant="outline">
                      {current?.record?.status === "not_eaten"
                        ? "未进食"
                        : current?.record
                          ? "已记录"
                          : "待记录"}
                    </Badge>
                  </div>
                  {current?.record?.canDiscuss && (
                    <RecordDiscussion
                      key={current.record.id}
                      kind="meal"
                      id={current.record.id}
                    />
                  )}
                </header>
                <div className="focused-meal-metrics">
                  <div>
                    <span>实际</span>
                    <strong>
                      {actual ? formatted(actual.energyKcal, true) : "—"}
                      <small>kcal</small>
                    </strong>
                  </div>
                  {planned && (
                    <div>
                      <span>计划</span>
                      <strong>
                        {formatted(planned.energyKcal, true)}
                        <small>kcal</small>
                      </strong>
                    </div>
                  )}
                  {actual &&
                    keys.slice(1).map(([k, label, unit]) => (
                      <div className="macro-value" key={k}>
                        <span>{label}</span>
                        <strong>
                          {formatted(actual[k])}
                          <small>{unit}</small>
                        </strong>
                      </div>
                    ))}
                </div>
                {foodItems.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          {current?.record ? "实际食物" : "计划食物"}
                        </TableHead>
                        <TableHead className="text-right">份量 (g)</TableHead>
                        <TableHead className="text-right">
                          能量 (kcal)
                        </TableHead>
                        <TableHead className="text-right">蛋白质 (g)</TableHead>
                        <TableHead className="text-right">脂肪 (g)</TableHead>
                        <TableHead className="text-right">碳水 (g)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {foodItems.map((f) => (
                        <TableRow key={f.id}>
                          <TableCell className="font-medium">
                            {f.name}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatted(f.grams)}
                          </TableCell>
                          {keys.map(([k]) => (
                            <TableCell key={k} className="text-right">
                              {formatted(f.values[k], k === "energyKcal")}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="meal-no-items">
                    {current?.record?.status === "not_eaten"
                      ? "本餐未进食"
                      : "尚无食物记录"}
                  </div>
                )}
              </article>
            </div>
          ) : (
            <div className="nutrition-empty">
              <Utensils size={28} aria-hidden="true" />
              <strong>当天尚无饮食安排</strong>
              <Link
                to={
                  "/coach/students/" +
                  studentId +
                  "/plans" +
                  (relationshipId ? "?relationshipId=" + relationshipId : "")
                }
              >
                查看计划 ↗
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
