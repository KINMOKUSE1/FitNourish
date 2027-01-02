import { shellHandlers } from "./test-fixtures/shell";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/meals.json";
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  http.get("*/api/v1/library/foods", () => HttpResponse.json(fixture.foods)),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("无计划仍可记加餐，但不虚构目标或记录完整率", async () => {
  let current: typeof fixture.noPlan | typeof fixture.extraDay = fixture.noPlan;
  server.use(
    http.get("*/api/v1/students/:id/nutrition-days/:day", () =>
      HttpResponse.json(current),
    ),
    http.put("*/api/v1/meals/:id", async ({ params, request }) => {
      const body = await request.json();
      expect(body).toMatchObject({
        mealSlotId: null,
        eatenOn: fixture.noPlan.day,
        items: [{ grams: 100 }],
      });
      const record = { ...fixture.extra, id: String(params.id) };
      current = { ...fixture.extraDay, additionalRecords: [record] };
      return HttpResponse.json(record);
    }),
  );
  const user = userEvent.setup();
  render(
    <App initialEntries={[`/student/nutrition?day=${fixture.noPlan.day}`]} />,
  );
  await user.click(await screen.findByRole("button", { name: "记录一餐" }));
  await user.click(await screen.findByRole("button", { name: "选择食物" }));
  await user.click(
    await screen.findByRole("button", {
      name: new RegExp(fixture.foods.items[0].name),
    }),
  );
  await user.clear(screen.getByLabelText(/实际克数/));
  await user.type(screen.getByLabelText(/实际克数/), "100");
  await user.click(screen.getByRole("button", { name: "保存这餐" }));
  expect((await screen.findAllByText("120", {}))[0]).toBeVisible();
  expect(
    document.querySelector(".student-diary-summary"),
  ).not.toHaveTextContent("0%");
  expect(
    screen.queryByRole("button", { name: "确认当日记录齐全" }),
  ).not.toBeInTheDocument();
});

test("首次标记未进食遇到断网时重试保留同一餐次标识与幂等键", async () => {
  const ids: string[] = [];
  const keys: (string | null)[] = [];
  server.use(
    http.get("*/api/v1/students/:id/nutrition-days/:day", () =>
      HttpResponse.json(fixture.initial),
    ),
    http.put("*/api/v1/meals/:id", ({ params, request }) => {
      ids.push(String(params.id));
      keys.push(request.headers.get("Idempotency-Key"));
      return HttpResponse.error();
    }),
  );
  const user = userEvent.setup();
  render(
    <App initialEntries={[`/student/nutrition?day=${fixture.initial.day}`]} />,
  );
  await user.click(
    await screen.findByRole("button", {
      name: fixture.initial.plannedMeals[0].slot.name + "更多操作",
    }),
  );
  await user.click(await screen.findByRole("menuitem", { name: "这餐没吃" }));
  await screen.findByRole("alert");
  await user.click(
    screen.getByRole("button", {
      name: fixture.initial.plannedMeals[0].slot.name + "更多操作",
    }),
  );
  await user.click(await screen.findByRole("menuitem", { name: "这餐没吃" }));
  await waitFor(() => expect(ids).toHaveLength(2));
  expect(ids[1]).toBe(ids[0]);
  expect(keys[1]).toBe(keys[0]);
});

test("计划不会算实绩，明确登记150g为180kcal，再改100g仅计120kcal", async () => {
  let current:
    typeof fixture.initial | typeof fixture.day150 | typeof fixture.day100 =
    fixture.initial;
  let count = 0;
  const identifiers: string[] = [];
  server.use(
    http.get("*/api/v1/students/:id/nutrition-days/:day", () =>
      HttpResponse.json(current),
    ),
    http.put("*/api/v1/meals/:id", async ({ params, request }) => {
      const body = (await request.json()) as { items: { grams: number }[] };
      count++;
      expect(body.items[0].grams).toBe(count === 1 ? 150 : 100);
      identifiers.push(String(params.id));
      const record = {
        ...(count === 1 ? fixture.record150 : fixture.record100),
        id: String(params.id),
      };
      current = structuredClone(count === 1 ? fixture.day150 : fixture.day100);
      current.plannedMeals[0].recordId = record.id;
      current.plannedMeals[0].record = record;
      return HttpResponse.json(record);
    }),
  );
  const user = userEvent.setup();
  render(
    <App initialEntries={[`/student/nutrition?day=${fixture.initial.day}`]} />,
  );
  expect(
    (
      await screen.findAllByRole("button", {
        name: "记录" + fixture.initial.plannedMeals[0].slot.name,
      })
    )[0],
  ).toBeVisible();
  await user.click(
    screen.getAllByRole("button", {
      name: "记录" + fixture.initial.plannedMeals[0].slot.name,
    })[0],
  );
  await user.click(screen.getByRole("button", { name: "带入推荐食物" }));
  const grams = screen.getByLabelText(/实际克数/);
  expect(grams).toHaveValue(200);
  await user.clear(grams);
  await user.type(grams, "150");
  await user.click(screen.getByRole("button", { name: "保存这餐" }));
  expect((await screen.findAllByText("180", {}))[0]).toBeVisible();
  await user.click(
    screen.getByRole("button", {
      name: "修改" + fixture.initial.plannedMeals[0].slot.name,
    }),
  );
  const corrected = screen.getByLabelText(/实际克数/);
  await user.clear(corrected);
  await user.type(corrected, "100");
  await user.click(screen.getByRole("button", { name: "保存这餐" }));
  expect((await screen.findAllByText("120", {}))[0]).toBeVisible();
  await waitFor(() => expect(identifiers).toHaveLength(2));
  expect(identifiers[1]).toBe(identifiers[0]);
});
