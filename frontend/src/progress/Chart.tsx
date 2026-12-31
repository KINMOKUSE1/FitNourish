import { useState } from "react";
type Point = { day: string; actual: number | null; target?: number | null };
const fmt = (v?: number | null) =>
  v == null ? "—" : v.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
export default function Chart({
  points,
  label,
  unit,
  measurement = false,
  selected,
  onSelect,
}: {
  points: Point[];
  label: string;
  unit: string;
  measurement?: boolean;
  selected?: number;
  onSelect?: (n: number) => void;
}) {
  const [cursor, setCursor] = useState<number>();
  if (!points.length) return <p>暂无记录</p>;
  const last = points.length - 1;
  const current = Math.min(last, selected ?? cursor ?? last);
  const choose = (i: number) => {
    setCursor(i);
    onSelect?.(i);
  };
  const values = points
    .flatMap((p) => [p.actual, p.target])
    .filter((x): x is number => x != null);
  const low = Math.min(...values),
    high = Math.max(...values);
  const range = values.length ? Math.max(1, high - low) : 1;
  const min = measurement && values.length ? Math.max(0, low - range * 0.2) : 0;
  const step = high >= 1000 ? 200 : high > 100 ? 20 : high > 10 ? 2 : 1;
  const max =
    measurement && values.length
      ? high + range * 0.2
      : Math.max(1, Math.ceil(high / step) * step);
  const hasGoal = points.some((p) => p.target != null);
  const dates = points.map((p) => Date.parse(p.day));
  const x = (i: number) =>
    measurement && dates[last] > dates[0]
      ? 3 + (94 * (dates[i] - dates[0])) / (dates[last] - dates[0])
      : ((i + 0.5) * 100) / points.length;
  const y = (value: number) => 94 - (88 * (value - min)) / (max - min);
  const active = points[current];
  const date = (i: number) =>
    measurement
      ? new Date(dates[i]).toLocaleDateString("zh-CN", {
          month: "2-digit",
          day: "2-digit",
        })
      : points[i].day.slice(5).replace("-", "/");
  const width = Math.min(6, 56 / points.length);
  const logged = points.filter((p) => p.actual != null);
  const changed =
    logged.length > 1 ? logged.at(-1)!.actual! - logged[0].actual! : null;
  const ticks = points.length > 7 ? [0, 7, 14, 21, last] : [0, last];
  const delta =
    active.actual != null && active.target != null
      ? active.actual - active.target
      : null;
  return (
    <div className="plot">
      <div className="readout">
        <span>
          <b>{fmt(active.actual)}</b> {unit}
        </span>
        {hasGoal && <span className="goal-key">目标 {fmt(active.target)}</span>}
        <time>
          {date(current)}{" "}
          {measurement &&
            new Date(dates[current]).toLocaleTimeString("zh-CN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
        </time>
      </div>
      <div className="chart-note">
        {measurement ? (
          <span>
            {logged.length} 条测量
            {changed != null
              ? " · 较首条 " +
                (changed > 0 ? "+" : "") +
                fmt(changed) +
                " " +
                unit
              : ""}
          </span>
        ) : (
          <span>
            有记录 {logged.length} / {points.length} 天
          </span>
        )}
        {delta != null && (
          <strong>
            {delta === 0
              ? "与目标相同"
              : (delta > 0 ? "超出 " : "距目标 ") +
                fmt(Math.abs(delta)) +
                " " +
                unit}
          </strong>
        )}
        {!measurement && active.actual == null && (
          <span>{hasGoal ? "未记录" : "无负重组"}</span>
        )}
      </div>
      <div className="graph">
        <div
          className="geometry"
          role="img"
          aria-label={
            label +
            "趋势图，详细数值见" +
            (measurement ? "下方测量历史" : "每日明细")
          }
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[6, 50, 94].map((v) => (
              <path
                key={v}
                d={"M0 " + v + "h100"}
                stroke="#e4e5e8"
                vectorEffect="non-scaling-stroke"
                strokeDasharray={v === 94 ? "" : "3 3"}
              />
            ))}
            {!measurement &&
              points.length > 7 &&
              ticks
                .slice(1, -1)
                .map((i) => (
                  <path
                    key={i}
                    d={"M" + x(i) + " 6v88"}
                    vectorEffect="non-scaling-stroke"
                    stroke="#d2d6dc"
                    strokeDasharray="2 4"
                  />
                ))}
            {measurement ? (
              <polyline
                fill="none"
                stroke="#414f92"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
                points={points
                  .map((p, i) => x(i) + "," + y(p.actual!))
                  .join(" ")}
              />
            ) : (
              points.map((p, i) => (
                <g key={i}>
                  {p.actual != null && (
                    <rect
                      x={x(i) - width / 2}
                      y={Math.min(y(p.actual), 93)}
                      width={width}
                      height={Math.max(1, 94 - y(p.actual))}
                      rx="0.36"
                      fill={
                        i === current
                          ? "#b93817"
                          : hasGoal
                            ? "#6876ae"
                            : "#363942"
                      }
                    />
                  )}
                  {p.target != null &&
                    [5, 2].map((weight) => (
                      <path
                        key={weight}
                        d={
                          "M" +
                          (x(i) - width * 0.66) +
                          " " +
                          y(p.target!) +
                          "h" +
                          width * 1.32
                        }
                        stroke={weight === 5 ? "white" : "#9c321b"}
                        strokeWidth={weight}
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                </g>
              ))
            )}
          </svg>
          {measurement &&
            points.map((p, i) => (
              <i
                key={i}
                style={{ left: x(i) + "%", top: y(p.actual!) + "%" }}
                data-selected={current === i}
              />
            ))}
          {[max, (min + max) / 2, min].map((v, i) => (
            <small key={i} style={{ top: 6 + i * 44 + "%" }}>
              {fmt(v)}
            </small>
          ))}
          <div className="ruler" style={{ left: x(current) + "%" }} />
        </div>
        <input
          aria-label={label + "读数"}
          aria-valuetext={date(current) + " " + fmt(active.actual) + unit}
          type="range"
          min={0}
          max={last}
          value={current}
          onChange={(e) => choose(+e.target.value)}
          onPointerMove={(e) => {
            if (!e.buttons && e.pointerType !== "touch") return;
            const rect = e.currentTarget.getBoundingClientRect();
            const pos = (100 * (e.clientX - rect.left)) / rect.width;
            choose(
              points.reduce(
                (best, _, i) =>
                  Math.abs(x(i) - pos) < Math.abs(x(best) - pos) ? i : best,
                0,
              ),
            );
          }}
        />
      </div>
      {!measurement && points.length <= 7 ? (
        <footer className="week-axis">
          {points.map((_, i) => (
            <span key={i} data-selected={i === current}>
              {date(i).slice(-2)}
            </span>
          ))}
        </footer>
      ) : (
        <footer>
          {measurement ? (
            <>
              <span>{date(0)}</span>
              {last > 0 && <span>{date(last)}</span>}
            </>
          ) : (
            ticks.map((t) => <span key={t}>{date(t)}</span>)
          )}
        </footer>
      )}
    </div>
  );
}
