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
  await user.click(await screen.findByRole("button", { name: "记录加餐" }));
  await screen.findByRole("option", {
    name: new RegExp(fixture.foods.items[0].name),
  });
  await user.selectOptions(
    screen.getByLabelText("选择实际食物"),
    fixture.foods.items[0].versionId,
  );
  await user.click(screen.getByRole("button", { name: "添加这种食物" }));
  await user.type(screen.getByLabelText("实际克数（g）"), "100");
  await user.click(screen.getByRole("button", { name: "保存实际饮食" }));
  expect(
    await screen.findByText("已记录摄入：120 kcal", { exact: true }),
  ).toBeVisible();
  expect(
    screen.getByText("此日期没有可见的营养目标，仍可记录个人饮食。", {
      exact: true,
    }),
  ).toBeVisible();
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
  await user.click(await screen.findByRole("button", { name: "标记未进食" }));
  await screen.findByRole("alert");
  await user.click(screen.getByRole("button", { name: "标记未进食" }));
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
    await screen.findByText("尚无实际摄入记录，不能按零计算。", {
      exact: true,
    }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "记录本餐" }));
  await user.click(screen.getByRole("button", { name: "按计划填写" }));
  const grams = screen.getByLabelText("实际克数（g）");
  expect(grams).toHaveValue(200);
  await user.clear(grams);
  await user.type(grams, "150");
  await user.click(screen.getByRole("button", { name: "保存实际饮食" }));
  expect(
    await screen.findByText("已记录摄入：180 kcal", { exact: true }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "修改这餐记录" }));
  const corrected = screen.getByLabelText("实际克数（g）");
  await user.clear(corrected);
  await user.type(corrected, "100");
  expect(screen.getByText(/预计全天/).parentElement).toHaveTextContent(
    "120 kcal",
  );
  await user.click(screen.getByRole("button", { name: "保存实际饮食" }));
  expect(
    await screen.findByText("已记录摄入：120 kcal", { exact: true }),
  ).toBeVisible();
  await waitFor(() => expect(identifiers).toHaveLength(2));
  expect(identifiers[1]).toBe(identifiers[0]);
});
test("追加食物时搜索其他名称不会提交或丢失先前的项目和估算", async () => {
  const chosen = fixture.foods.items[0];
  let writes = 0;
  server.use(
    http.get("*/api/v1/students/:id/nutrition-days/:day", () =>
      HttpResponse.json(fixture.noPlan),
    ),
    http.get("*/api/v1/library/foods", ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.has("search")
          ? { items: [], nextCursor: null }
          : fixture.foods,
      ),
    ),
    http.put("*/api/v1/meals/:id", () => {
      writes++;
      return HttpResponse.error();
    }),
  );
  const user = userEvent.setup();
  render(
    <App initialEntries={[`/student/nutrition?day=${fixture.noPlan.day}`]} />,
  );
  await user.click(await screen.findByRole("button", { name: "记录加餐" }));
  await screen.findByRole("option", { name: new RegExp(chosen.name) });
  await user.selectOptions(
    screen.getByLabelText("选择实际食物"),
    chosen.versionId,
  );
  await user.click(screen.getByRole("button", { name: "添加这种食物" }));
  await user.type(screen.getByLabelText("实际克数（g）"), "100");
  await user.click(screen.getByRole("button", { name: /追加食物/ }));
  await user.type(screen.getByLabelText("搜索食物名称"), "其他{Enter}");
  await waitFor(() =>
    expect(
      screen.queryByRole("option", { name: new RegExp(chosen.name) }),
    ).not.toBeInTheDocument(),
  );
  expect(
    screen.getByRole("heading", { name: new RegExp(chosen.name) }),
  ).toBeVisible();
  expect(screen.getByText("120 kcal")).toBeVisible();
  expect(writes).toBe(0);
});
