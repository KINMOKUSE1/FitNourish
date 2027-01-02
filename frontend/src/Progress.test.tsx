import { shellHandlers } from "./test-fixtures/shell";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/progress.json";
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  ...shellHandlers,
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
    await screen.findByRole("img", { name: "历史计划完整训练比例 66.7%" }),
  ).toBeVisible();
  expect(
    screen.getByRole("progressbar", { name: "能量达标比例" }),
  ).toHaveAttribute("aria-valuenow", "100");
  expect(
    document.querySelector(".student-progress-completeness"),
  ).toHaveTextContent("1/2 天");
  await user.click(screen.getByRole("button", { name: "近30天" }));
  await waitFor(() => expect(requests).toContain("30"));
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
    await screen.findByRole("img", {
      name: /历史计划完整训练比例，无可统计安排/,
    }),
  ).toBeVisible();
  expect(
    screen.getByRole("progressbar", { name: "能量达标比例，暂无可评估记录" }),
  ).toHaveAttribute("aria-valuenow", "0");
  expect(
    screen.queryByRole("img", { name: /比例 0%/ }),
  ).not.toBeInTheDocument();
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
  await screen.findByText("66.7%", {});
  revoked = true;
  fireEvent(window, new Event("focus"));
  await screen.findByText("内容不存在或已无权访问。", {});
  expect(screen.queryByText("66.7%", {})).not.toBeInTheDocument();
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
  const exercise = fixture.workouts.items[0].exercises[0];
  await screen.findByText(fixture.workouts.items[0].title, {});
  await user.click(screen.getByRole("button", { name: "按动作查记录" }));
  await user.click(
    await screen.findByRole("button", { name: new RegExp(exercise.name) }),
  );
  await waitFor(() => expect(selected).toBe(exercise.exerciseId));
});

test("饮食历史显示实际值并定位实际日期", async () => {
  server.use(
    http.get("*/api/v1/students/:id/meals", () =>
      HttpResponse.json(fixture.meals),
    ),
  );
  render(<App initialEntries={["/student/meals"]} />);
  expect(await screen.findByText("180", {})).toBeVisible();
  expect(
    screen.getByRole("link", { name: new RegExp(fixture.meals.items[0].name) }),
  ).toHaveAttribute(
    "href",
    `/student/nutrition?day=${fixture.meals.items[0].eatenOn}#meal-${fixture.meals.items[0].id}`,
  );
});
