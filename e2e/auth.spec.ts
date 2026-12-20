import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, expect, chromium, type Page } from "@playwright/test";
const password = "ExamplePass48!";
const email = () =>
  `browser-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}
async function register(page: Page, address: string, role: string) {
  await page.goto("/register");
  await page.getByLabel("邮箱", { exact: true }).fill(address);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByLabel("确认密码", { exact: true }).fill(password);
  await page.getByLabel("注册身份").selectOption({ label: role });
  await noOverflow(page);
  await page.getByRole("button", { name: "注册账号" }).click();
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
}
async function login(
  page: Page,
  address: string,
  remember = false,
  pass = password,
) {
  await page.goto("/login");
  await submitLogin(page, address, remember, pass);
}
async function submitLogin(
  page: Page,
  address: string,
  remember = false,
  pass = password,
) {
  await page.getByLabel("邮箱", { exact: true }).fill(address);
  await page.getByLabel("密码", { exact: true }).fill(pass);
  await page.getByLabel("记住登录").setChecked(remember);
  await noOverflow(page);
  await page.getByRole("button", { name: "登录", exact: true }).click();
}
test("anonymous visitor cannot enter a coach home", async ({ page }) => {
  await page.goto("/coach");
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  await expect(
    page.getByRole("button", { name: "登录", exact: true }),
  ).toBeVisible();
});
for (const [role, path, viewport] of [
  ["教练", "coach", { width: 1440, height: 900 }],
  ["学员", "student", { width: 390, height: 844 }],
] as const) {
  test(`${role} registers, enters only own role and logs out`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    const address = email();
    await page.goto("/register");
    await page.screenshot({
      path: info.outputPath(`${path}-register.png`),
      fullPage: true,
    });
    await register(page, address, role);
    await page.screenshot({
      path: info.outputPath(`${path}-login.png`),
      fullPage: true,
    });
    await login(page, address);
    await expect(page).toHaveURL(new RegExp(`/${path}$`));
    await expect(
      page.getByRole("heading", { name: `${role}首页` }),
    ).toBeVisible();
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath(`${path}-home.png`),
      fullPage: true,
    });
    await page.goto(path === "coach" ? "/student" : "/coach");
    await expect(page).toHaveURL(new RegExp(`/${path}$`));
    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
    await page.goto(`/${path}`);
    await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  });
}
test("duplicate email is rejected without changing role", async ({ page }) => {
  const address = email();
  await register(page, address, "学员");
  await page.goto("/register");
  await page.getByLabel("邮箱", { exact: true }).fill(address.toUpperCase());
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByLabel("确认密码", { exact: true }).fill(password);
  await page.getByLabel("注册身份").selectOption({ label: "教练" });
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/accounts") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "注册账号" }).click();
  expect((await response).status()).toBe(409);
  await expect(page.getByRole("alert")).toBeVisible();
  await login(page, address);
  await expect(page).toHaveURL(/\/student$/);
});
for (const remember of [false, true]) {
  test(`remember=${remember} survives exactly a real browser restart`, async () => {
    const profile = await mkdtemp(join(tmpdir(), "fitnourish-e2e-"));
    const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173";
    const launch = () =>
      chromium.launchPersistentContext(profile, {
        channel: process.env.E2E_CHANNEL ?? "chrome",
        baseURL,
        viewport: { width: 390, height: 844 },
        args: ["--disable-session-crashed-bubble"],
      });
    let context = await launch();
    try {
      const page = context.pages()[0];
      const address = email();
      await register(page, address, "学员");
      await login(page, address, remember);
      await expect(page).toHaveURL(/\/student$/);
      await context.close();
      context = await launch();
      const reopened = context.pages()[0];
      await reopened.goto("/student");
      await expect(reopened).toHaveURL(
        remember ? /\/student$/ : /\/login(?:\?.*)?$/,
      );
      if (remember)
        await expect(
          reopened.getByRole("heading", { name: "学员首页" }),
        ).toBeVisible();
    } finally {
      await context.close();
      await rm(profile, { recursive: true, force: true });
    }
  });
}

test.describe("session revocation on focus", () => {
  test("password change revokes both browsers and accepts only the new password", async ({
    page,
    browser,
  }) => {
    const address = email();
    await register(page, address, "学员");
    await login(page, address);
    await expect(page).toHaveURL(/\/student$/);
    const second = await browser.newContext();
    try {
      const other = await second.newPage();
      await login(other, address);
      await expect(other).toHaveURL(/\/student$/);
      await page.getByRole("link", { name: "修改密码" }).click();
      await expect(page).toHaveURL(/\/password$/);
      await page.getByLabel("当前密码", { exact: true }).fill(password);
      await page.getByLabel("新密码", { exact: true }).fill("ChangedPass48!");
      await page
        .getByLabel("确认新密码", { exact: true })
        .fill("ChangedPass48!");
      await noOverflow(page);
      await page.getByRole("button", { name: "保存新密码" }).click();
      await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
      // Headless Chrome has no OS window focus; dispatch the browser focus event
      // consumed by the application, without reloading or changing the URL.
      await other.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(other).toHaveURL(/\/login(?:\?.*)?$/);
      await login(page, address);
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
      await login(page, address, false, "ChangedPass48!");
      await expect(page).toHaveURL(/\/student$/);
    } finally {
      await second.close();
    }
  });
});

test("anonymous password entry resumes password form after login", async ({
  page,
}) => {
  const address = email();
  await register(page, address, "学员");
  await page.goto("/password");
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
  // Submit the redirected login form without navigating away from its entry state.
  await submitLogin(page, address);
  await expect(page).toHaveURL(/\/password$/);
  await expect(page.getByLabel("当前密码", { exact: true })).toBeVisible();
});
