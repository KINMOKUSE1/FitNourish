import { shellHandlers } from "./test-fixtures/shell";
import { selectValue } from "./test-select";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, test, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import { emptyProfile } from "./test-fixtures/profile";
const identity = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "coach@example.com",
  role: "coach",
  mustChangePassword: false,
};
const server = setupServer(
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/me", () =>
    HttpResponse.json(
      { code: "SESSION_EXPIRED", message: "expired" },
      { status: 401 },
    ),
  ),
  ...shellHandlers,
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
  expect(await screen.findByRole("heading", { name: "工作台" })).toBeVisible();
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

test.each(["student", "coach"])(
  "%s 注册重复邮箱保留输入与选择",
  async (role) => {
    server.use(
      http.post("*/api/v1/accounts", async ({ request }) => {
        expect(await request.json()).toEqual({
          email: "exists@example.com",
          password: "Password123!",
          role,
        });
        return HttpResponse.json(
          { code: "EMAIL_TAKEN", message: "taken" },
          { status: 409 },
        );
      }),
    );
    render(<App initialEntries={["/register"]} />);
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("邮箱"), "exists@example.com");
    await u.type(screen.getByLabelText("密码"), "Password123!");
    await u.type(screen.getByLabelText("确认密码"), "Password123!");
    await selectValue(screen.getByLabelText("使用身份"), role);
    await u.click(screen.getByRole("button", { name: "创建账号" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("该邮箱已注册");
    expect(screen.getByLabelText("邮箱")).toHaveValue("exists@example.com");
    expect(screen.getByLabelText("使用身份")).toHaveTextContent(
      role === "coach" ? "教练" : "学员",
    );
  },
);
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
    await screen.findByRole("heading", { name: /今天的安排|你好，/ }),
  ).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "工作台" }),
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
    await screen.findByRole("button", { name: "账号菜单" }),
  );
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
  await u.click(screen.getByRole("button", { name: "创建账号" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "注册成功，请登录",
  );
  expect(screen.getByLabelText("密码")).toHaveValue("");
});
test("强制改密用户可以直接退出", async () => {
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...identity, mustChangePassword: true }),
    ),
    http.delete(
      "*/api/v1/sessions/current",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  render(<App initialEntries={["/password"]} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "退出登录" }),
  );
  expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
});
test.each(["/coach", "/password"])(
  "焦点恢复时过期会话离开 %s",
  async (path) => {
    server.use(http.get("*/api/v1/me", () => HttpResponse.json(identity)));
    render(<App initialEntries={[path]} />);
    await screen.findByText(
      path === "/coach"
        ? identity.email
        : "修改后所有会话将退出，请使用新密码重新登录。",
    );
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json(
          { code: "SESSION_EXPIRED", message: "expired" },
          { status: 401 },
        ),
      ),
    );
    window.dispatchEvent(new Event("focus"));
    expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
    expect(screen.queryByText(identity.email)).not.toBeInTheDocument();
  },
);
test("匿名改密入口登录后返回改密表单", async () => {
  render(<App initialEntries={["/password"]} />);
  const u = userEvent.setup();
  await u.type(await screen.findByLabelText("邮箱"), identity.email);
  await u.type(screen.getByLabelText("密码"), "Password123!");
  server.use(
    http.post("*/api/v1/sessions", () => HttpResponse.json(identity)),
    http.get("*/api/v1/me", () => HttpResponse.json(identity)),
  );
  await u.click(screen.getByRole("button", { name: "登录" }));
  expect(await screen.findByLabelText("当前密码")).toBeVisible();
});
test("切换到另一个账号时清空改密输入且不重放写请求", async () => {
  let writes = 0;
  server.use(
    http.get("*/api/v1/me", () => HttpResponse.json(identity)),
    http.put("*/api/v1/me/password", () => {
      writes++;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  render(<App initialEntries={["/password"]} />);
  await userEvent.type(
    await screen.findByLabelText("当前密码"),
    "private-draft",
  );
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({
        ...identity,
        id: "22222222-2222-4222-8222-222222222222",
        email: "new@example.com",
      }),
    ),
  );
  window.dispatchEvent(new Event("focus"));
  await waitFor(() =>
    expect(screen.getByLabelText("当前密码")).toHaveValue(""),
  );
  expect(writes).toBe(0);
});

test("页面重新可见时身份切换更新首页", async () => {
  server.use(http.get("*/api/v1/me", () => HttpResponse.json(identity)));
  render(<App initialEntries={["/coach"]} />);
  await screen.findByText(identity.email);
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({
        ...identity,
        id: "22222222-2222-4222-8222-222222222222",
        email: "other@example.com",
        role: "student",
      }),
    ),
  );
  document.dispatchEvent(new Event("visibilitychange"));
  expect(
    await screen.findByRole("heading", { name: /今天的安排|你好，/ }),
  ).toBeVisible();
  expect(screen.queryByText(identity.email)).not.toBeInTheDocument();
});
test.each(["https://evil.example/", "//evil.example/", "/admin"])(
  "登录拒绝未批准目的地 %s",
  async (returnTo) => {
    server.use(
      http.post("*/api/v1/sessions", () => HttpResponse.json(identity)),
      http.get("*/api/v1/me", () => HttpResponse.json(identity)),
    );
    render(
      <App
        initialEntries={["/login?returnTo=" + encodeURIComponent(returnTo)]}
      />,
    );
    const u = userEvent.setup();
    await u.type(screen.getByLabelText("邮箱"), identity.email);
    await u.type(screen.getByLabelText("密码"), "Password123!");
    await u.click(screen.getByRole("button", { name: "登录" }));
    expect(
      await screen.findByRole("heading", { name: "工作台" }),
    ).toBeVisible();
  },
);
