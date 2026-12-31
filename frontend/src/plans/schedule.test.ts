import { expect, test } from "vitest";
import {
  firstAvailable,
  moveDates,
  dose,
  statusOf,
  overlapWith,
  visibleSpan,
} from "./schedule";
const range = {
  kind: "training" as const,
  effectiveFrom: "2026-12-27",
  effectiveTo: "2027-01-02",
};
const draft = {
  kind: "training" as const,
  startsOn: "2027-01-01",
  endsOn: "2027-01-07",
};
test("生效期含首尾，失去窗口的版本也归档", () => {
  expect(statusOf(range, "2026-12-26")).toBe("待生效");
  expect(statusOf(range, "2026-12-27")).toBe("生效中");
  expect(statusOf(range, "2027-01-02")).toBe("生效中");
  expect(statusOf(range, "2027-01-03")).toBe("已结束");
  expect(
    statusOf({ effectiveFrom: null, effectiveTo: null }, "2026-12-30"),
  ).toBe("无生效期");
});
test("草稿只与同类的实际有效期比较，按交集显示跨年冲突", () => {
  expect(overlapWith(draft, [range])).toEqual([
    { start: "2027-01-01", end: "2027-01-02" },
  ]);
  expect(
    overlapWith(draft, [
      { ...range, kind: "nutrition" },
      { ...range, effectiveTo: "2026-12-31" },
      { ...range, effectiveFrom: null },
    ]),
  ).toEqual([]);
  expect(overlapWith({ ...draft, startsOn: null }, [range])).toEqual([]);
});
test("时间轴裁切跨窗安排，单日占一格，窗外不绘制", () => {
  expect(
    visibleSpan("2026-12-28", range.effectiveFrom, range.effectiveTo),
  ).toEqual([0, 6]);
  expect(visibleSpan("2026-12-28", "2027-01-10", "2027-01-10")).toEqual([
    13, 14,
  ]);
  expect(visibleSpan("2026-12-28", "2027-01-11", "2027-01-13")).toBeNull();
  expect(visibleSpan("2026-12-28", "2027-01-01", "2026-12-29")).toBeNull();
});
test("顺延避开连续的同类窗口，忽略营养，保持天数与内容顺序", () => {
  const starts = firstAvailable(
    draft,
    [
      { ...range, effectiveFrom: "2027-01-07", effectiveTo: "2027-01-09" },
      range,
      { ...range, kind: "nutrition", effectiveTo: "2027-02-02" },
    ],
    "2026-12-31",
  );
  expect(starts).toBe("2027-01-10");
  const entries = [
    { id: "a", day: draft.startsOn },
    { id: "b", day: null },
    { id: "c", day: draft.startsOn },
  ];
  expect(moveDates(entries, 9).map((e) => e.day)).toEqual([
    "2027-01-10",
    null,
    "2027-01-10",
  ]);
  expect(entries[0].day).toBe(draft.startsOn);
  expect(
    firstAvailable({ ...draft, endsOn: null }, [range], "2026-12-31"),
  ).toBeNull();
});
test("训练负荷只计算有已知重量和次数的组，不把自重和计时折算成公斤", () => {
  expect(
    dose([
      { kg: 40, reps: 10 },
      { kg: 45, reps: 8 },
      { seconds: 50 },
      { reps: 10 },
    ]),
  ).toEqual({ kg: 760, loaded: 2 });
});
