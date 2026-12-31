import { useState } from "react";
import { Link } from "react-router";
import { addDays, businessToday } from "./plans/types";
import type { RecordingDay } from "./meals/types";
import { formatted } from "./plans/nutrition-types";
import type { components } from "./api.generated";
import { ChevronRight, Salad } from "lucide-react";
type CalendarData = components["schemas"]["CalendarView"];
export function Week({
  from,
  selected,
  data,
  onDay,
}: {
  from: string;
  selected?: string;
  data?: CalendarData;
  onDay: (day: string) => void;
}) {
  return (
    <div className="week" role="group" aria-label="按天查看">
      {Array.from({ length: 7 }, (_, i) => {
        const date = addDays(from, i),
          items = data?.items.filter((x) => x.day === date);
        const training =
          items?.some((item) => item.kind === "training") ||
          data?.actualWorkouts?.some((v) => v.day === date);
        const nutrition =
          items?.some((item) => item.kind === "nutrition") ||
          data?.actualNutrition?.some((v) => v.day === date);
        return (
          <button
            key={date}
            type="button"
            aria-pressed={selected === date}
            aria-current={date === businessToday() ? "date" : undefined}
            aria-label={
              date + (training ? " 有训练" : "") + (nutrition ? " 有饮食" : "")
            }
            onClick={() => onDay(date)}
          >
            <span>{"日一二三四五六"[new Date(date).getUTCDay()]}</span>
            <b>{Number(date.slice(-2))}</b>
            <span>
              {training && <i />}
              {nutrition && <i className="food-dot" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
export function Fuel({ data, href }: { data: RecordingDay; href?: string }) {
  const { actual, targets } = data;
  const [remaining, toggle] = useState(false);
  const showGap = remaining && actual && targets;
  const pct = (a?: number | null, t?: number | null) =>
    t && a != null ? Math.min(100, Math.max(0, (a / t) * 100)) : 0;
  return (
    <section className="panel fuel">
      <div className="line">
        <h2>
          <Salad />
          饮食摄入
        </h2>
        {href ? (
          <Link to={href}>
            {data.day > businessToday() ? "查看饮食" : "记录饮食"}
            <ChevronRight />
          </Link>
        ) : (
          <span>
            {data.confirmed
              ? "已确认齐全"
              : data.missingMealIds.length
                ? "待记录 " + data.missingMealIds.length + " 餐"
                : "实际摄入"}
          </span>
        )}
      </div>
      <div className="fuel-body">
        <div className="dial">
          <strong>
            {showGap
              ? formatted(targets.energyKcal - actual.energyKcal, true)
              : actual
                ? formatted(actual.energyKcal, true)
                : "—"}
          </strong>
          <small>
            {targets && !showGap
              ? " / " + formatted(targets.energyKcal, true)
              : ""}{" "}
            kcal
          </small>
          {targets && actual && (
            <button
              type="button"
              className="quiet swap"
              onClick={() => toggle(!remaining)}
              aria-label={remaining ? "显示已摄入" : "显示剩余量"}
            >
              {remaining ? "剩余额度" : "已摄入"} ⇄
            </button>
          )}
          {targets && (
            <div className="calorie-meter">
              <div className="meter">
                <i
                  style={{
                    width: pct(actual?.energyKcal, targets.energyKcal) + "%",
                  }}
                />
              </div>
              <svg viewBox="0 0 401 9" preserveAspectRatio="none" aria-hidden>
                {Array.from({ length: 41 }, (_, i) => (
                  <path
                    key={i}
                    d={`M${10 * i + 0.5} 0v${i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3}`}
                    stroke="currentColor"
                  />
                ))}
              </svg>
            </div>
          )}
        </div>
        <div className="macros">
          {(["proteinG", "carbohydrateG", "fatG"] as const).map((key, i) => (
            <div key={key}>
              <div className="line">
                <span>{["蛋白质", "碳水", "脂肪"][i]}</span>
                <span>
                  <b>
                    {showGap
                      ? formatted(targets[key] - actual[key])
                      : actual
                        ? formatted(actual[key])
                        : "—"}
                  </b>
                  {targets && !showGap ? " / " + formatted(targets[key]) : ""} g
                </span>
              </div>
              <div className="meter">
                <i
                  style={{ width: pct(actual?.[key], targets?.[key]) + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="line fuel-foot">
        <span>
          {showGap
            ? "负数表示已超出目标"
            : targets
              ? data.confirmed
                ? "已确认齐全"
                : data.missingMealIds.length
                  ? "待记录 " + data.missingMealIds.length + " 餐"
                  : "待核对"
              : "未设置目标"}
        </span>
        <span>
          {actual && targets
            ? (targets.energyKcal >= actual.energyKcal ? "距目标 " : "超出 ") +
              formatted(
                Math.abs(targets.energyKcal - actual.energyKcal),
                true,
              ) +
              " kcal"
            : actual
              ? "已记录"
              : "还没有摄入记录"}
        </span>
      </div>
    </section>
  );
}
