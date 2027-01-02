import { shellHandlers } from "./test-fixtures/shell";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/stage-review.json";

const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
  http.get("*/api/v1/students/:id/progress", ({ params }) =>
    HttpResponse.json(
      params.id === fixture.studentId ? fixture.report : fixture.otherReport,
    ),
  ),
  http.get("*/api/v1/stage-reviews/:id", () =>
    HttpResponse.json(fixture.ready),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("URL中其他学员的复盘不能混入当前学员的进度上下文", async () => {
  render(
    <App
      initialEntries={[
        `/coach/students/${fixture.otherStudentId}/progress?relationshipId=${fixture.otherRelationship.id}&stageReviewId=${fixture.ready.id}`,
      ]}
    />,
  );
  expect(
    await screen.findByText("这条复盘属于其他学员，请从对应学员打开。", {}),
  ).toBeVisible();
  expect(
    screen.queryByRole("region", { name: "本阶段结论" }),
  ).not.toBeInTheDocument();
});

test("切换统计窗口后旧建议不可转为草稿，必须重新预览", async () => {
  const user = userEvent.setup();
  render(
    <App
      initialEntries={[
        `/coach/students/${fixture.studentId}/progress?relationshipId=${fixture.relationship.id}&stageReviewId=${fixture.ready.id}`,
      ]}
    />,
  );
  await screen.findByRole("region", { name: "本阶段结论" });
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", { name: "近 30 天" }));
  await user.click(await screen.findByRole("button", { name: "查看复盘" }));
  await screen.findByRole("region", { name: "本阶段结论" });
  expect(screen.getByRole("button", { name: "去编排训练" })).toBeDisabled();
});
