import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import { shellHandlers } from "./test-fixtures/shell";
import { namedProfile } from "./test-fixtures/profile";
import library from "./test-fixtures/library.json";
import { setBusinessDate } from "./business-time";
const student = {
  id: namedProfile.studentId,
  role: "student",
  email: "mobile@example.com",
  mustChangePassword: false,
};
const server = setupServer(
  http.get("*/api/v1/me", () => HttpResponse.json(student)),
  http.get("*/api/v1/me/profile", () => HttpResponse.json(namedProfile)),
  http.get("*/api/v1/notifications", () =>
    HttpResponse.json({ items: [], nextCursor: null }),
  ),
  http.get("*/api/v1/library/foods", () => HttpResponse.json(library.foods)),
  http.get("*/api/v1/library/exercises", () =>
    HttpResponse.json(library.exercises),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  setBusinessDate(null);
});
afterAll(() => server.close());
test("账号设置把身份、资料、教练与通知串联起来", async () => {
  render(<App initialEntries={["/student/account"]} />);
  expect(
    await screen.findByRole("heading", { name: "账号与设置" }),
  ).toBeVisible();
  expect(screen.getByText(student.email)).toBeVisible();
  expect(screen.getByRole("link", { name: /修改密码/ })).toHaveAttribute(
    "href",
    "/password",
  );
  expect(screen.getByRole("link", { name: /我的教练/ })).toHaveAttribute(
    "href",
    "/student/relationships",
  );
  expect(screen.getByRole("link", { name: /通知/ })).toHaveAttribute(
    "href",
    "/student/notifications",
  );
});
test("从账号页退出后清除私人页面", async () => {
  let authenticated = true;
  server.use(
    http.get("*/api/v1/me", () =>
      authenticated
        ? HttpResponse.json(student)
        : HttpResponse.json({ code: "SESSION_EXPIRED" }, { status: 401 }),
    ),
    http.delete("*/api/v1/sessions/current", () => {
      authenticated = false;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/account"]} />);
  await user.click(await screen.findByRole("button", { name: "退出登录" }));
  expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
  expect(screen.queryByText(student.email)).not.toBeInTheDocument();
});
test("空通知提供联系教练入口", async () => {
  render(<App initialEntries={["/student/notifications"]} />);
  expect(
    await screen.findByRole("heading", { name: "暂时没有新通知" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "联系教练" })).toHaveAttribute(
    "href",
    "/student/messages",
  );
});
test("标记通知已读只更新所选通知", async () => {
  const notices = [
    {
      id: "n-1",
      kind: "relationship_started",
      relationshipId: "r-1",
      createdAt: "2026-12-31T04:00:00Z",
      readAt: null as string | null,
    },
    {
      id: "n-2",
      kind: "profile_suggestion",
      relationshipId: "r-1",
      createdAt: "2026-12-31T03:00:00Z",
      readAt: null as string | null,
    },
  ];
  const writes: string[] = [];
  server.use(
    http.get("*/api/v1/notifications", () =>
      HttpResponse.json({ items: notices, nextCursor: null }),
    ),
    http.put("*/api/v1/notifications/:id/read", ({ params }) => {
      writes.push(String(params.id));
      notices.find((n) => n.id === params.id)!.readAt = "2026-12-31T05:00:00Z";
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/notifications"]} />);
  const row = (
    await screen.findByRole("heading", { name: "新的指导开始了" })
  ).closest("article")!;
  await user.click(within(row).getByRole("button", { name: "标为已读" }));
  await waitFor(() => expect(writes).toEqual(["n-1"]));
  expect(await within(row).findByText("已读")).toBeVisible();
  expect(screen.getAllByRole("button", { name: "标为已读" })).toHaveLength(1);
});
test("食物份量试算更新热量而不创建饮食记录", async () => {
  let writes = 0;
  server.use(
    http.put("*/api/v1/meals/:id", () => {
      writes++;
      return HttpResponse.error();
    }),
  );
  const user = userEvent.setup();
  render(<App initialEntries={["/student/library/foods"]} />);
  const food = library.foods.items[0];
  await user.click(
    await screen.findByRole("button", { name: new RegExp(food.name) }),
  );
  const grams = await screen.findByLabelText("试算份量");
  await user.clear(grams);
  await user.type(grams, "150");
  expect(
    within(screen.getByRole("dialog")).getByText(
      String(food.energyKcal * 1.5),
      {},
    ),
  ).toBeVisible();
  await user.clear(grams);
  await user.type(grams, "0");
  expect(await screen.findByText("输入大于0、至多5000克的份量")).toBeVisible();
  expect(writes).toBe(0);
});
test("动作详情按稳定动作标识返回自己的历史记录", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={["/student/library/exercises"]} />);
  const exercise = library.exercises.items[0];
  await user.click(
    await screen.findByRole("button", { name: new RegExp(exercise.name) }),
  );
  expect(
    await screen.findByRole("link", { name: "查看我的动作记录" }),
  ).toHaveAttribute("href", `/student/workouts?exerciseId=${exercise.id}`);
  expect(
    screen.queryByRole("button", { name: "编辑" }),
  ).not.toBeInTheDocument();
});
test("个人菜单提供全部个人功能并保留返回路径", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={["/student/nutrition?day=2026-12-31"]} />);
  await user.click(await screen.findByRole("button", { name: "打开个人菜单" }));
  const menu = within(screen.getByRole("dialog"));
  for (const title of [
    "个人资料",
    "我的教练",
    "训练记录",
    "饮食日志",
    "体测与目标",
    "进度照片",
    "动作库",
    "食物库",
    "账号与设置",
  ])
    expect(menu.getByRole("link", { name: title })).toBeVisible();
});
test("更改密码前校验两次输入，保留当前填写", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={["/password"]} />);
  await user.type(await screen.findByLabelText("当前密码", {}), "OldPass123!");
  await user.type(screen.getByLabelText("新密码", {}), "NewPass123!");
  await user.type(screen.getByLabelText("确认新密码", {}), "OtherPass123!");
  await user.click(screen.getByRole("button", { name: "保存新密码" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "两次新密码不一致",
  );
  expect(screen.getByLabelText("当前密码", {})).toHaveValue("OldPass123!");
});
test("密码显隐切换保留输入值与可访问名称", async () => {
  const user = userEvent.setup();
  render(<App initialEntries={["/login"]} />);
  const input = await screen.findByLabelText("密码", {});
  await user.type(input, "VisiblePass123!");
  await user.click(screen.getByRole("button", { name: "显示密码" }));
  expect(input).toHaveAttribute("type", "text");
  expect(input).toHaveValue("VisiblePass123!");
  await user.click(screen.getByRole("button", { name: "隐藏密码" }));
  expect(input).toHaveAttribute("type", "password");
});
