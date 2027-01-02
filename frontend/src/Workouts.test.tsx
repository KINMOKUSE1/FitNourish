import { shellHandlers } from "./test-fixtures/shell";
import {
  render,
  screen,
  within,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/workouts.json";
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(fixture.student)),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("保存冲突后展示服务端实际值，同时保留本次组输入", async () => {
  let conflicted = false;
  server.use(
    http.get("*/api/v1/workouts/:id", () =>
      HttpResponse.json(conflicted ? fixture.first : fixture.initial),
    ),
    http.put("*/api/v1/workouts/:id/exercises/:order/sets/:number", () => {
      conflicted = true;
      return HttpResponse.json(
        { code: "REVISION_CONFLICT", message: "conflict" },
        { status: 409 },
      );
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />);
  const group = within(await screen.findByRole("group", { name: "第 1 组" }));
  await user.type(group.getByLabelText(/实际重量/), "50");
  await user.type(group.getByLabelText(/实际次数/), "10");
  await user.click(group.getByRole("button", { name: /保存第.*组/ }));
  expect(await screen.findByText(/已保存：40 kg × 10 次/)).toBeVisible();
  expect(group.getByLabelText(/实际重量/)).toHaveValue(50);
});

test("多端刷新保留未保存组输入，并以原修订拒绝覆盖", async () => {
  let updated = false;
  let submitted: unknown;
  server.use(
    http.get("*/api/v1/workouts/:id", () =>
      HttpResponse.json(updated ? fixture.first : fixture.initial),
    ),
    http.put(
      "*/api/v1/workouts/:id/exercises/:order/sets/:number",
      async ({ request }) => {
        submitted = await request.json();
        return HttpResponse.json(
          { code: "REVISION_CONFLICT", message: "conflict" },
          { status: 409 },
        );
      },
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />);
  const first = within(await screen.findByRole("group", { name: "第 1 组" }));
  await user.type(first.getByLabelText(/实际重量/), "50");
  await user.type(first.getByLabelText(/实际次数/), "10");
  updated = true;
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(screen.getByText(/已保存：40 kg/)).toBeVisible());
  expect(first.getByLabelText(/实际重量/)).toHaveValue(50);
  await user.click(first.getByRole("button", { name: /保存第.*组/ }));
  await screen.findByText(/这一组已在其他页面更新/);
  expect(submitted).toBeUndefined();
  expect(first.getByLabelText(/实际重量/)).toHaveValue(50);
});

test("没有计划也能从动作库自主开练，实际组保持为空", async () => {
  let body: unknown;
  server.use(
    http.get("*/api/v1/library/exercises", () =>
      HttpResponse.json(fixture.library),
    ),
    http.post("*/api/v1/workouts", async ({ request }) => {
      body = await request.json();
      return HttpResponse.json(fixture.autonomous, { status: 201 });
    }),
    http.get("*/api/v1/workouts/:id", () =>
      HttpResponse.json(fixture.autonomous),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/workouts/new"]} />);
  await user.click(
    await screen.findByRole("button", { name: "选择第一个动作" }),
  );
  await user.click(
    await screen.findByRole("button", {
      name: new RegExp(fixture.initial.exercises[0].name),
    }),
  );
  await user.click(screen.getByRole("button", { name: /完成选择/ }));
  fireEvent.change(screen.getByLabelText("训练日期"), {
    target: { value: fixture.autonomous.performedOn },
  });
  await user.click(screen.getByRole("button", { name: /开始记录|进入补录/ }));
  expect(
    await screen.findByRole("heading", { name: fixture.autonomous.title }),
  ).toBeVisible();
  expect(body).toMatchObject({
    slotId: null,
    exercises: [
      {
        exerciseVersionId: fixture.initial.exercises[0].exerciseVersionId,
        setCount: 3,
      },
    ],
  });
  expect(
    within(screen.getByRole("group", { name: "第 1 组" })).getByLabelText(
      /实际重量/,
    ),
  ).toHaveValue(null);
});

test("手机逐组保存后刷新续练，部分结束显示2/3和760kg，目标不自动填实绩", async () => {
  let saved:
    typeof fixture.initial | typeof fixture.second | typeof fixture.partial =
    fixture.initial;
  const keys: (string | null)[] = [];
  server.use(
    http.get("*/api/v1/workouts/:id", () => HttpResponse.json(saved)),
    http.put(
      "*/api/v1/workouts/:id/exercises/:order/sets/:number",
      async ({ params, request }) => {
        keys.push(request.headers.get("Idempotency-Key"));
        const body = (await request.json()) as { kg: number; reps: number };
        expect(body).toMatchObject(
          params.number === "1" ? { kg: 40, reps: 10 } : { kg: 45, reps: 8 },
        );
        saved = params.number === "1" ? fixture.first : fixture.second;
        return HttpResponse.json(saved);
      },
    ),
    http.patch("*/api/v1/workouts/:id/status", () => {
      saved = fixture.partial;
      return HttpResponse.json(saved);
    }),
  );
  const user = userEvent.setup();
  let app = render(
    <App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />,
  );
  const first = within(await screen.findByRole("group", { name: "第 1 组" }));
  expect(first.getByLabelText(/实际重量/)).toHaveValue(null);
  await user.type(first.getByLabelText(/实际重量/), "40");
  await user.type(first.getByLabelText(/实际次数/), "10");
  await user.click(first.getByRole("button", { name: /保存第.*组/ }));
  await waitFor(() =>
    expect(
      screen.getByRole("progressbar", { name: "已保存组次进度" }),
    ).toBeVisible(),
  );
  const second = within(screen.getByRole("group", { name: "第 2 组" }));
  await user.type(second.getByLabelText(/实际重量/), "45");
  await user.type(second.getByLabelText(/实际次数/), "8");
  await user.click(second.getByRole("button", { name: /保存第.*组/ }));
  await waitFor(() =>
    expect(
      screen.getByRole("progressbar", { name: "已保存组次进度" }),
    ).toHaveAttribute("aria-valuenow", String((2 / 3) * 100)),
  );
  app.unmount();
  app = render(
    <App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />,
  );
  expect(
    within(
      await screen.findByRole("group", { name: "第 1 组" }),
    ).getByLabelText(/实际重量/),
  ).toHaveValue(40);
  expect(
    within(screen.getByRole("group", { name: "第 3 组" })).getByLabelText(
      /实际重量/,
    ),
  ).toHaveValue(null);
  await user.click(screen.getByRole("button", { name: "结束训练" }));
  await user.click(
    await screen.findByRole("button", { name: "保存已做的组并结束" }),
  );
  expect(await screen.findByText(/· 部分结束/)).toBeVisible();
  expect(keys.every(Boolean)).toBe(true);
});
