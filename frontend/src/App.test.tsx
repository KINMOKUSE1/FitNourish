import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, test, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
const identity = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "coach@example.com",
  role: "coach",
  mustChangePassword: false,
};
const server = setupServer(
  http.get("*/api/v1/me", () =>
    HttpResponse.json(
      { code: "SESSION_EXPIRED", message: "expired" },
      { status: 401 },
    ),
  ),
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
test("登录后进入服务端身份对应的教练首页", async () => {
  server.use(
    http.post("*/api/v1/sessions", () => HttpResponse.json(identity)),
    http.get("*/api/v1/me", () => HttpResponse.json(identity)),
  );
  render(<App initialEntries={["/login"]} />);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("邮箱"), "coach@example.com");
  await user.type(screen.getByLabelText("密码"), "Password123!");
  await user.click(screen.getByRole("button", { name: "登录" }));
  expect(
    await screen.findByRole("heading", { name: "教练首页" }),
  ).toBeVisible();
});
test("修改密码后要求使用新密码重新登录", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(identity)),
    http.put(
      "*/api/v1/me/password",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  render(<App initialEntries={["/password"]} />);
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("当前密码"), "OldPassword123!");
  await user.type(screen.getByLabelText("新密码"), "NewPassword123!");
  await user.type(screen.getByLabelText("确认新密码"), "NewPassword123!");
  await user.click(screen.getByRole("button", { name: "保存新密码" }));
  expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
});

test("重复邮箱保留注册输入并给出明确错误", async () => {
  server.use(
    http.post("*/api/v1/accounts", () =>
      HttpResponse.json(
        { code: "EMAIL_TAKEN", message: "taken" },
        { status: 409 },
      ),
    ),
  );
  render(<App initialEntries={["/register"]} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("邮箱"), "exists@example.com");
  await u.type(screen.getByLabelText("密码"), "Password123!");
  await u.type(screen.getByLabelText("确认密码"), "Password123!");
  await u.click(screen.getByRole("button", { name: "注册账号" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("该邮箱已注册");
  expect(screen.getByLabelText("邮箱")).toHaveValue("exists@example.com");
});
test("错误凭据按错误码提示且不清空邮箱", async () => {
  server.use(
    http.post("*/api/v1/sessions", () =>
      HttpResponse.json(
        { code: "INVALID_CREDENTIALS", message: "invalid" },
        { status: 401 },
      ),
    ),
  );
  render(<App initialEntries={["/login"]} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("邮箱"), "wrong@example.com");
  await u.type(screen.getByLabelText("密码"), "Wrong123!");
  await u.click(screen.getByRole("button", { name: "登录" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "邮箱或密码不正确",
  );
});
test("学员直接访问教练地址只能进入学员首页", async () => {
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, role: "student" }),
    ),
  );
  render(<App initialEntries={["/coach"]} />);
  expect(
    await screen.findByRole("heading", { name: "学员首页" }),
  ).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "教练首页" }),
  ).not.toBeInTheDocument();
});
test("过期身份无法进入私有页面", async () => {
  render(<App initialEntries={["/coach"]} />);
  expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
});
test("临时凭据只能进入改密入口", async () => {
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, mustChangePassword: true }),
    ),
  );
  render(<App initialEntries={["/coach"]} />);
  expect(await screen.findByLabelText("当前密码")).toBeVisible();
  expect(
    screen.queryByRole("link", { name: "返回首页" }),
  ).not.toBeInTheDocument();
});
test("退出后移除私人首页", async () => {
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(identity)),
    http.delete(
      "*/api/v1/sessions/current",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  render(<App initialEntries={["/coach"]} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "退出登录" }),
  );
  expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
  expect(screen.queryByText(identity.email)).not.toBeInTheDocument();
});
test("注册成功后明确提示登录且清空注册密码", async () => {
  server.use(
    http.post("*/api/v1/accounts", () =>
      HttpResponse.json(identity, { status: 201 }),
    ),
  );
  render(<App initialEntries={["/register"]} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("邮箱"), "new@example.com");
  await u.type(screen.getByLabelText("密码"), "Password123!");
  await u.type(screen.getByLabelText("确认密码"), "Password123!");
  await u.click(screen.getByRole("button", { name: "注册账号" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "注册成功，请登录",
  );
  expect(screen.getByLabelText("密码")).toHaveValue("");
});
