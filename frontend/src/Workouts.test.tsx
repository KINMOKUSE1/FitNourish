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
  await user.type(group.getByLabelText("实际重量（kg）"), "50");
  await user.type(group.getByLabelText("实际次数"), "10");
  await user.click(group.getByRole("button", { name: "保存本组" }));
  expect(
    await screen.findByText("已保存：40 kg × 10 次", { exact: true }),
  ).toBeVisible();
  expect(group.getByLabelText("实际重量（kg）")).toHaveValue(50);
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
  await user.type(first.getByLabelText("实际重量（kg）"), "50");
  await user.type(first.getByLabelText("实际次数"), "10");
  updated = true;
  window.dispatchEvent(new Event("focus"));
  await screen.findByText("记录已有新修订，当前输入已保留，请核对后重新载入。");
  expect(first.getByLabelText("实际重量（kg）")).toHaveValue(50);
  await user.click(first.getByRole("button", { name: "保存本组" }));
  await waitFor(() =>
    expect(submitted).toMatchObject({ revision: 1, kg: 50, reps: 10 }),
  );
  expect(first.getByLabelText("实际重量（kg）")).toHaveValue(50);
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
  await screen.findByRole("option", {
    name: new RegExp(fixture.initial.exercises[0].name),
  });
  await user.selectOptions(
    await screen.findByLabelText("选择训练动作"),
    fixture.initial.exercises[0].exerciseVersionId,
  );
  await user.click(screen.getByRole("button", { name: "添加这个动作" }));
  fireEvent.change(screen.getByLabelText("实际训练日期"), {
    target: { value: fixture.autonomous.performedOn },
  });
  await user.click(screen.getByRole("button", { name: "开始自主训练" }));
  expect(
    await screen.findByRole("heading", { name: "训练执行记录" }),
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
      "实际重量（kg）",
    ),
  ).toHaveValue(null);
});

test("手机逐组保存后刷新续练，部分结束显示2/3和760kg，目标不自动填实绩", async () => {
  let saved: typeof fixture.initial | typeof fixture.second = fixture.initial;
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
    http.patch("*/api/v1/workouts/:id/status", () =>
      HttpResponse.json(fixture.partial),
    ),
  );
  const user = userEvent.setup();
  let app = render(
    <App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />,
  );
  const first = within(await screen.findByRole("group", { name: "第 1 组" }));
  expect(first.getByLabelText("实际重量（kg）")).toHaveValue(null);
  await user.type(first.getByLabelText("实际重量（kg）"), "40");
  await user.type(first.getByLabelText("实际次数"), "10");
  await user.click(first.getByRole("button", { name: "保存本组" }));
  await waitFor(() =>
    expect(screen.getByText(/已保存 1 \/ 3 组/)).toBeVisible(),
  );
  const second = within(screen.getByRole("group", { name: "第 2 组" }));
  await user.type(second.getByLabelText("实际重量（kg）"), "45");
  await user.type(second.getByLabelText("实际次数"), "8");
  await user.click(second.getByRole("button", { name: "保存本组" }));
  await waitFor(() => expect(screen.getByText(/760 kg/)).toBeVisible());
  app.unmount();
  app = render(
    <App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />,
  );
  expect(
    within(
      await screen.findByRole("group", { name: "第 1 组" }),
    ).getByLabelText("实际重量（kg）"),
  ).toHaveValue(40);
  expect(
    within(screen.getByRole("group", { name: "第 3 组" })).getByLabelText(
      "实际重量（kg）",
    ),
  ).toHaveValue(null);
  await user.click(screen.getByRole("button", { name: "部分结束" }));
  expect(
    await screen.findByText("状态：部分结束", { exact: true }),
  ).toBeVisible();
  expect(keys.every(Boolean)).toBe(true);
});
test("按目标完成只写选中的一组，保存后显示休息与下一组", async () => {
  let body: unknown;
  server.use(
    http.get("*/api/v1/workouts/:id", () => HttpResponse.json(fixture.initial)),
    http.put(
      "*/api/v1/workouts/:id/exercises/1/sets/1",
      async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(fixture.first);
      },
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={[`/student/workouts/${fixture.initial.id}`]} />);
  const group = within(await screen.findByRole("group", { name: "第 1 组" }));
  expect(group.getByLabelText("实际次数")).toHaveValue(null);
  await user.click(group.getByRole("button", { name: "按目标完成" }));
  expect(await group.findByText("已保存：40 kg × 10 次")).toBeVisible();
  expect(body).toMatchObject({
    revision: fixture.initial.revision,
    kg: 40,
    reps: 10,
    mode: "weighted",
  });
  expect(screen.getByRole("region", { name: "组间休息" })).toBeVisible();
  expect(screen.getByRole("button", { name: /下一组.*第 2 组/ })).toBeVisible();
  expect(
    within(screen.getByRole("group", { name: "第 2 组" })).getByLabelText(
      "实际次数",
    ),
  ).toHaveValue(null);
});
test("批量确认跳过手填组，按返回修订继续，结束后不启动计时", async () => {
  const writes: number[] = [];
  const latest = structuredClone(fixture.initial);
  server.use(
    http.get("*/api/v1/workouts/:id", () => HttpResponse.json(latest)),
    http.put(
      "*/api/v1/workouts/:id/exercises/1/sets/:n",
      async ({ request, params }) => {
        const body = (await request.json()) as { revision: number };
        expect(body.revision).toBe(latest.revision);
        writes.push(Number(params.n));
        latest.revision++;
        latest.summary.savedSets++;
        Object.assign(latest.exercises[0].sets, {
          [writes.length - 1]: { setNo: Number(params.n), ...body },
        });
        return HttpResponse.json(latest);
      },
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/workouts/" + latest.id]} />);
  const group = within(await screen.findByRole("group", { name: "第 2 组" }));
  await user.type(group.getByLabelText("实际次数"), "6");
  await user.click(screen.getByRole("button", { name: "批量确认" }));
  await user.click(screen.getByRole("button", { name: "按目标保存 2 组" }));
  await waitFor(() => expect(writes).toEqual([1, 3]));
  expect(group.getByLabelText("实际次数")).toHaveValue(6);
  expect(screen.queryByRole("region", { name: "组间休息" })).toBeNull();
  await user.type(group.getByLabelText("实际重量（kg）"), "42");
  await user.click(group.getByRole("button", { name: "保存本组" }));
  await waitFor(() => expect(writes).toEqual([1, 3, 2]));
});
