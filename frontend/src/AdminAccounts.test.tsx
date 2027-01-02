import { shellHandlers } from "./test-fixtures/shell";
import { render, screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { App } from "./App";
import { emptyProfile } from "./test-fixtures/profile";

const admin = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@example.com",
  role: "admin",
  mustChangePassword: false,
};
const account = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "student@example.com",
  role: "student",
  mustChangePassword: false,
  disabledAt: null,
  createdAt: "2026-12-21T00:00:00Z",
};
const server = setupServer(
  http.get("*/api/v1/me/profile", () => HttpResponse.json(emptyProfile)),
  http.get("*/api/v1/me", () => HttpResponse.json(admin)),
  http.get("*/api/v1/admin/accounts", () =>
    HttpResponse.json({ items: [account], nextCursor: null }),
  ),
  ...shellHandlers,
);
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});
afterAll(() => server.close());

test("管理员从首页进入账号列表并查看状态", async () => {
  render(<App initialEntries={["/admin"]} />);
  const link = await screen.findByRole("link", { name: "账号管理" });
  link.click();
  const row = await screen.findByRole("row", { name: /student@example.com/ });
  expect(within(row).getByText("学员")).toBeVisible();
  expect(within(row).getByText("正常")).toBeVisible();
  expect(within(row).getByRole("button", { name: "禁用" })).toBeVisible();
});

test("禁用需要确认，失败保留列表，成功可恢复", async () => {
  const u = userEvent.setup();
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<App initialEntries={["/admin/accounts"]} />);
  await u.click(await screen.findByRole("button", { name: "禁用" }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining(account.email));
  expect(
    within(screen.getByRole("row", { name: /student@example.com/ })).getByText(
      "正常",
    ),
  ).toBeVisible();
  confirm.mockReturnValue(true);
  server.use(
    http.patch("*/api/v1/admin/accounts/:id/status", () =>
      HttpResponse.json(
        { code: "ACCOUNT_NOT_FOUND", message: "missing" },
        { status: 404 },
      ),
    ),
  );
  await u.click(screen.getByRole("button", { name: "禁用" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("账号不存在");
  expect(screen.getByText(account.email)).toBeVisible();
  let disabledAt: string | null = null;
  server.use(
    http.get("*/api/v1/admin/accounts", () =>
      HttpResponse.json({
        items: [{ ...account, disabledAt }],
        nextCursor: null,
      }),
    ),
    http.patch("*/api/v1/admin/accounts/:id/status", async ({ request }) => {
      const body = (await request.json()) as { disabled: boolean };
      disabledAt = body.disabled ? "2026-12-21T00:00:00Z" : null;
      return HttpResponse.json({ ...account, disabledAt });
    }),
  );
  await u.click(screen.getByRole("button", { name: "禁用" }));
  await u.click(await screen.findByRole("button", { name: "恢复" }));
  expect(await screen.findByRole("button", { name: "禁用" })).toBeVisible();
});

test("重置确认后仅在当前页面显示临时凭据，可隐藏且不存入浏览器存储", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  server.use(
    http.post("*/api/v1/admin/accounts/:id/password-reset", () =>
      HttpResponse.json({
        temporaryCredential: "random-temporary-credential49",
      }),
    ),
  );
  render(<App initialEntries={["/admin/accounts"]} />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("button", { name: "重置凭据" }));
  expect(await screen.findByLabelText("临时凭据")).toHaveValue(
    "random-temporary-credential49",
  );
  expect(screen.getByText(/首次登录必须修改密码/)).toBeVisible();
  expect(JSON.stringify(localStorage)).not.toContain(
    "random-temporary-credential49",
  );
  expect(JSON.stringify(sessionStorage)).not.toContain(
    "random-temporary-credential49",
  );
  await u.click(screen.getByRole("button", { name: "已安全保存，隐藏凭据" }));
  expect(screen.queryByLabelText("临时凭据")).not.toBeInTheDocument();
});

test.each(["focus", "visibilitychange"])(
  "%s 重新校验身份后清除账号列表和临时凭据",
  async (eventName) => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    server.use(
      http.post("*/api/v1/admin/accounts/:id/password-reset", () =>
        HttpResponse.json({ temporaryCredential: "discard-on-session-expiry" }),
      ),
    );
    render(<App initialEntries={["/admin/accounts"]} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "重置凭据" }),
    );
    await screen.findByLabelText("临时凭据");
    server.use(
      http.get("*/api/v1/me", () =>
        HttpResponse.json(
          { code: "SESSION_EXPIRED", message: "expired" },
          { status: 401 },
        ),
      ),
    );
    (eventName === "focus" ? window : document).dispatchEvent(
      new Event(eventName),
    );
    expect(await screen.findByRole("button", { name: "登录" })).toBeVisible();
    expect(screen.queryByText(account.email)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("临时凭据")).not.toBeInTheDocument();
  },
);

test("切换管理员身份后清除上一管理员的临时凭据", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  server.use(
    http.post("*/api/v1/admin/accounts/:id/password-reset", () =>
      HttpResponse.json({ temporaryCredential: "discard-on-account-switch" }),
    ),
  );
  render(<App initialEntries={["/admin/accounts"]} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "重置凭据" }),
  );
  await screen.findByLabelText("临时凭据");
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({
        ...admin,
        id: "33333333-3333-4333-8333-333333333333",
        email: "other-owner@example.com",
      }),
    ),
    http.get("*/api/v1/admin/accounts", () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
  );
  window.dispatchEvent(new Event("focus"));
  expect(await screen.findByText("没有符合条件的账号。")).toBeVisible();
  expect(screen.queryByLabelText("临时凭据")).not.toBeInTheDocument();
});

test("学员直接访问管理员列表被带回自己的入口", async () => {
  server.use(
    http.get("*/api/v1/me", () =>
      HttpResponse.json({ ...admin, role: "student" }),
    ),
  );
  render(<App initialEntries={["/admin/accounts"]} />);
  expect(
    await screen.findByRole("heading", { name: /今天的安排|你好，/ }),
  ).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "账号管理" }),
  ).not.toBeInTheDocument();
});
