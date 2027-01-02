import { shellHandlers } from "./test-fixtures/shell";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import fixture from "./test-fixtures/library.json";
const server = setupServer(
  http.get("*/api/v1/me", () =>
    HttpResponse.json({
      id: fixture.adminId,
      email: "admin@example.com",
      role: "admin",
      mustChangePassword: false,
    }),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test("冲突后重新载入服务器新版本，保留输入直到明确重载", async () => {
  const item = fixture.exercises.items[0];
  let revision = 1;
  server.use(
    http.get("*/api/v1/admin/library/exercises", () =>
      HttpResponse.json({
        items: [
          {
            ...item,
            revision,
            instructions:
              revision === 1 ? item.instructions : "另一个管理员的新版",
          },
        ],
        nextCursor: null,
      }),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/admin/library/exercises"]} />);
  await user.click(await screen.findByRole("button", { name: "编辑" }));
  await user.clear(screen.getByLabelText("动作说明"));
  await user.type(screen.getByLabelText("动作说明"), "未保存的输入");
  revision = 2;
  window.dispatchEvent(new Event("focus"));
  await screen.findByText("当前版本 2 · 可用于新选择");
  expect(screen.getByLabelText("动作说明")).toHaveValue("未保存的输入");
  await user.click(screen.getByRole("button", { name: "重新载入当前版本" }));
  expect(screen.getByLabelText("动作说明")).toHaveValue("另一个管理员的新版");
});

test("管理员编辑动作时提交当前版本，停用后仍可查看旧版", async () => {
  const item = fixture.exercises.items[0];
  let sent: unknown;
  server.use(
    http.get("*/api/v1/admin/library/exercises", () =>
      HttpResponse.json(fixture.exercises),
    ),
    http.put("*/api/v1/admin/library/exercises/:id", async ({ request }) => {
      sent = await request.json();
      return HttpResponse.json({ ...item, enabled: false, revision: 2 });
    }),
    http.get("*/api/v1/library/exercises/:id/versions", () =>
      HttpResponse.json(fixture.exercises),
    ),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/admin/library/exercises"]} />);
  await user.click(await screen.findByRole("button", { name: "编辑" }));
  await user.click(screen.getByLabelText("供新选择使用"));
  await user.click(screen.getByRole("button", { name: "保存新版本" }));
  expect(await screen.findByText("条目已保存，历史版本已保留。")).toBeVisible();
  expect(sent).toMatchObject({ revision: 1, enabled: false });
  await user.click(screen.getByRole("button", { name: "版本历史" }));
  expect(await screen.findByText("版本 1")).toBeVisible();
});

test("学员食物选择器展示每100g和生熟状态，不提供管理员编辑入口", async () => {
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({
        id: "student54",
        email: "student@example.com",
        role: "student",
        mustChangePassword: false,
      }),
    ),
    http.get("*/api/v1/library/foods", () => HttpResponse.json(fixture.foods)),
  );
  render(<App initialEntries={["/student/library/foods"]} />);
  expect(await screen.findByText("示例燕麦")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: /示例燕麦/ }));
  expect(await screen.findByText(/每100克/)).toBeVisible();
  expect(screen.getByText(/自编教学样例/)).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "编辑" }),
  ).not.toBeInTheDocument();
});
