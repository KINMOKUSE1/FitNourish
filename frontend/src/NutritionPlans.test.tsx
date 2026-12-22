import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/nutrition-plans.json";
const server = setupServer(
  http.get("*/api/v1/students/:id/plan-versions", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.coach)),
  http.get("*/api/v1/drafts/:id", () => HttpResponse.json(fixture.draft)),
  http.get("*/api/v1/library/foods", () => HttpResponse.json(fixture.foods)),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("营养草稿按实际计划克数保存，预览总量并明确确认交付", async () => {
  let sent: unknown;
  server.use(
    http.put("*/api/v1/drafts/:id", async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json(fixture.updatedDraft);
    }),
    http.post("*/api/v1/drafts/:id/preview", () =>
      HttpResponse.json(fixture.preview),
    ),
    http.post("*/api/v1/drafts/:id/deliver", () =>
      HttpResponse.json(fixture.version, { status: 201 }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/coach/drafts/${fixture.draft.id}`]} />);
  const grams = await screen.findByLabelText("计划克数（g）");
  await user.clear(grams);
  await user.type(grams, "150");
  await user.click(screen.getByRole("button", { name: "保存草稿" }));
  expect(
    await screen.findByText("草稿已保存，尚未交付。", { exact: true }),
  ).toBeVisible();
  expect(sent).toMatchObject({
    kind: "nutrition",
    revision: 1,
    content: { days: [{ meals: [{ items: [{ grams: 150 }] }] }] },
  });
  await user.click(screen.getByRole("button", { name: "预览交付" }));
  expect(
    await screen.findByText("计划 180 kcal", { exact: true }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "确认交付给学员" }));
  expect(
    await screen.findByText("计划已交付。已交付内容保持只读。", {
      exact: true,
    }),
  ).toBeVisible();
});

test("学员能看见营养计划，但不会把计划量当作已吃", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
    http.get("*/api/v1/students/:id/calendar", () =>
      HttpResponse.json(fixture.calendar),
    ),
    http.get("*/api/v1/students/:id/plan-versions", () =>
      HttpResponse.json({ items: [fixture.version], nextCursor: null }),
    ),
  );
  render(<App initialEntries={["/student/calendar"]} />);
  expect(await screen.findByText("早餐", { exact: true })).toBeVisible();
  expect(screen.getByText("尚无实际饮食记录", { exact: true })).toBeVisible();
});
