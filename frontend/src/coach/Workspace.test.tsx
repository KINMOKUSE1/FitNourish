import { shellHandlers } from "../test-fixtures/shell";
import { render, screen } from "@testing-library/react";
import { test, expect, afterEach, beforeAll, afterAll } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "../App";
import { emptyProfile } from "../test-fixtures/profile";
const server = setupServer(
  http.get("*/api/v1/me", () =>
    HttpResponse.json({
      id: "c",
      role: "coach",
      email: "coach@example.org",
      mustChangePassword: false,
    }),
  ),
  http.get("*/api/v1/relationships", () =>
    HttpResponse.json({
      items: [
        { id: "a", coachId: "c", studentId: "s", endedAt: null },
        { id: "b", coachId: "c", studentId: "old", endedAt: "2025-01-02" },
      ],
    }),
  ),
  http.get("*/api/v1/students/s/profile", () =>
    HttpResponse.json({
      ...emptyProfile,
      basic: { ...emptyProfile.basic, displayName: "李明" },
      relationshipId: "a",
    }),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());
test("学员名单只列在带学员，进入概览携带本次关系", async () => {
  render(<App initialEntries={["/coach/students"]} />);
  expect(await screen.findByRole("link", { name: "李明" })).toHaveAttribute(
    "href",
    "/coach/students/s/overview?relationshipId=a",
  );
  expect(screen.getAllByRole("row")).toHaveLength(2);
});
test("单人导航保留指导关系，切换业务不丢失上下文", async () => {
  render(
    <App initialEntries={["/coach/students/s/profile?relationshipId=a"]} />,
  );
  expect(await screen.findByRole("link", { name: "计划编排" })).toHaveAttribute(
    "href",
    "/coach/students/s/plans?relationshipId=a",
  );
});
