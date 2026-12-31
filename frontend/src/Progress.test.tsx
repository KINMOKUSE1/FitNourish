import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/progress.json";
import metrics from "./test-fixtures/metrics.json";
const server = setupServer(
  http.get("*/api/v1/students/:id/goals", () =>
    HttpResponse.json(metrics.goals),
  ),
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("进度页显示66.7%且达标1/1与记录齐全1/2分别统计，窗口重新请求", async () => {
  const requests: string[] = [];
  server.use(
    http.get("*/api/v1/students/:id/progress", ({ request }) => {
      const days = new URL(request.url).searchParams.get("days") ?? "7";
      requests.push(days);
      return HttpResponse.json(
        days === "30" ? fixture.report30 : fixture.report7,
      );
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/progress"]} />);
  expect(
    await screen.findByRole("region", { name: "历史训练完成情况" }),
  ).toHaveTextContent("完成率 66.7%");
  expect(
    screen.getByRole("region", { name: "历史营养比较" }),
  ).toHaveTextContent("记录齐全 1/2");
  expect(
    screen.getByRole("region", { name: "历史营养比较" }),
  ).toHaveTextContent(/能量.*达标 1\/1/);
  expect(await screen.findByLabelText("阶段体重变化")).toHaveTextContent(
    "-4 kg",
  );
  await user.selectOptions(screen.getByLabelText("统计区间"), "30");
  await screen.findByText("近 30 日（今天单列）", { exact: true });
  expect(requests).toContain("30");
});

test("无计划不展示虚构的0%完成或达标率", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.solo)),
    http.get("*/api/v1/students/:id/progress", () =>
      HttpResponse.json(fixture.noPlan7),
    ),
  );
  render(<App initialEntries={["/student/progress"]} />);
  expect(
    await screen.findByText("已结束日期暂无训练安排。", { exact: true }),
  ).toBeVisible();
  expect(
    screen.getByText("已结束日期暂无营养安排。", { exact: true }),
  ).toBeVisible();
  expect(screen.queryByText(/完成率 0%/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("region", { name: "历史营养比较" }),
  ).toHaveTextContent("暂无可比较的完整记录");
});

test("教练切回失权进度页后隐藏旧统计", async () => {
  let revoked = false;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
    http.get("*/api/v1/students/:id/progress", () =>
      revoked
        ? HttpResponse.json(fixture.denied, { status: 404 })
        : HttpResponse.json(fixture.coachReport7),
    ),
  );
  render(
    <App initialEntries={[`/coach/students/${fixture.student.id}/progress`]} />,
  );
  await screen.findByRole("region", { name: "历史训练完成情况" });
  revoked = true;
  fireEvent(window, new Event("focus"));
  await screen.findByText("内容不存在或已无权访问。", { exact: true });
  expect(
    screen.queryByRole("region", { name: "历史训练完成情况" }),
  ).not.toBeInTheDocument();
});

test("训练历史的动作筛选传稳定动作标识", async () => {
  let selected: string | null = null;
  server.use(
    http.get("*/api/v1/students/:id/workouts", ({ request }) => {
      selected = new URL(request.url).searchParams.get("exerciseId");
      return HttpResponse.json(fixture.workouts);
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/workouts"]} />);
  const selector = await screen.findByLabelText("筛选已记录的动作");
  const exercise = fixture.workouts.items[0].exercises[0];
  await user.selectOptions(selector, exercise.exerciseId);
  await waitFor(() => expect(selected).toBe(exercise.exerciseId));
});

test("饮食历史显示实际值并定位实际日期", async () => {
  server.use(
    http.get("*/api/v1/students/:id/meals", () =>
      HttpResponse.json(fixture.meals),
    ),
  );
  render(<App initialEntries={["/student/meals"]} />);
  expect(await screen.findByText(/180 kcal/)).toBeVisible();
  expect(screen.getByRole("link", { name: "查看当日记录" })).toHaveAttribute(
    "href",
    `/student/nutrition?day=${fixture.meals.items[0].eatenOn}#meal-${fixture.meals.items[0].id}`,
  );
});
