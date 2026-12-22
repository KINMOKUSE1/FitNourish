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
    await screen.findByText("这条复盘属于其他学员或指导关系，请重新预览。", {
      exact: true,
    }),
  ).toBeVisible();
  expect(
    screen.queryByRole("region", { name: "阶段复盘结果" }),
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
  await screen.findByRole("region", { name: "阶段复盘结果" });
  await user.selectOptions(screen.getByLabelText("统计区间"), "30");
  await screen.findByText("此结果使用另一统计区间，请重新预览当前区间。", {
    exact: true,
  });
  await user.click(
    screen.getByLabelText("已核对依据、缺失项与调整建议，仅新建待审草稿"),
  );
  expect(screen.getByRole("button", { name: "转为训练草稿" })).toBeDisabled();
});
