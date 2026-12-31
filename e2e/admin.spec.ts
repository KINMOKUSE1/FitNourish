import { provisionAdministrator } from "./fixtures/admin.js";
import { test, expect, type Page, type Locator } from "@playwright/test";

const password = "Browser-admin-example49!";
const address = (role: string) =>
  `${role}-${Date.now()}-${crypto.randomUUID()}@example.com`;

async function login(page: Page, email: string, secret = password) {
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(email);
  await page.getByLabel("密码", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "登录", exact: true }).click();
}

async function confirm(page: Page, button: Locator, accepted = true) {
  page.once("dialog", (dialog) =>
    accepted ? dialog.accept() : dialog.dismiss(),
  );
  await button.click();
}

test("管理员禁用恢复及重置凭据贯通独立学员会话", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60_000);
  const { email: owner, password: ownerPassword } = provisionAdministrator();
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, owner, ownerPassword);
  await expect(page.getByRole("heading", { name: "管理员首页" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "关系状态", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "账号管理", exact: true }).click();
  const learnerContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    const learner = await learnerContext.newPage();
    const student = address("student");
    await learner.goto("/register");
    await learner.getByLabel("邮箱", { exact: true }).fill(student);
    await learner.getByLabel("密码", { exact: true }).fill(password);
    await learner.getByLabel("确认密码", { exact: true }).fill(password);
    await learner.getByRole("button", { name: "注册账号" }).click();
    await expect(learner.getByRole("status")).toBeVisible();
    await login(learner, student);
    await expect(learner).toHaveURL(/\/student$/);
    await page.getByLabel("搜索邮箱").fill(student);
    await page.getByRole("button", { name: "查询账号" }).click();
    const row = page.getByRole("row").filter({ hasText: student });
    await expect(row).toBeVisible();
    await confirm(
      page,
      row.getByRole("button", { name: "禁用", exact: true }),
      false,
    );
    await expect(
      row.getByRole("button", { name: "禁用", exact: true }),
    ).toBeVisible();
    await confirm(page, row.getByRole("button", { name: "禁用", exact: true }));
    await expect(page.getByRole("status")).toContainText("账号已禁用");
    await page.screenshot({
      path: info.outputPath("admin-disabled-1440.png"),
      fullPage: true,
    });
    await learner.getByRole("link", { name: "修改密码", exact: true }).click();
    await expect(learner).toHaveURL(/\/login(?:\?.*)?$/);
    await confirm(page, row.getByRole("button", { name: "恢复", exact: true }));
    await expect(page.getByRole("status")).toContainText("账号已恢复");
    await learner.goto("/student");
    await expect(learner).toHaveURL(/\/login(?:\?.*)?$/);
    await login(learner, student);
    await expect(learner).toHaveURL(/\/student$/);
    // Let the three home queries finish before testing revocation on navigation.
    // Otherwise a pending response can already redirect the learner to login.
    await expect(
      learner.getByRole("heading", { name: "没有计划训练" }),
    ).toBeVisible();
    await expect(
      learner.getByRole("heading", { name: "饮食摄入" }),
    ).toBeVisible();
    await expect(learner.getByText(/档案完成度/).first()).toBeVisible();
    await confirm(
      page,
      row.getByRole("button", { name: "重置凭据", exact: true }),
    );
    const temporary = await page
      .getByLabel("临时凭据", { exact: true })
      .inputValue();
    await learner.getByRole("link", { name: "修改密码", exact: true }).click();
    await expect(learner).toHaveURL(/\/login(?:\?.*)?$/);
    await login(learner, student, temporary);
    await expect(learner).toHaveURL(/\/password$/);
    await expect(
      learner.getByRole("button", { name: "退出登录", exact: true }),
    ).toBeVisible();
    await expect(
      learner.getByRole("link", { name: "返回首页", exact: true }),
    ).toHaveCount(0);
    await learner.getByLabel("当前密码", { exact: true }).fill(temporary);
    await learner.getByLabel("新密码", { exact: true }).fill(temporary);
    await learner.getByLabel("确认新密码", { exact: true }).fill(temporary);
    await learner
      .getByRole("button", { name: "保存新密码", exact: true })
      .click();
    await expect(learner.getByRole("alert")).toContainText(
      "新密码必须与临时凭据不同",
    );
    await learner
      .getByLabel("新密码", { exact: true })
      .fill("Browser-replacement49!");
    await learner
      .getByLabel("确认新密码", { exact: true })
      .fill("Browser-replacement49!");
    await learner.screenshot({
      path: info.outputPath("student-password-390.png"),
      fullPage: true,
    });
    await learner
      .getByRole("button", { name: "保存新密码", exact: true })
      .click();
    await expect(learner.getByRole("status")).toContainText("密码已修改");
    await login(learner, student, temporary);
    await expect(learner.getByRole("alert")).toContainText("邮箱或密码不正确");
    await login(learner, student, "Browser-replacement49!");
    await expect(learner).toHaveURL(/\/student$/);
    await learner.goto("/admin/accounts");
    await expect(learner).toHaveURL(/\/student$/);
    await page.getByRole("button", { name: "已安全保存，隐藏凭据" }).click();
    await expect(page.getByLabel("临时凭据", { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByLabel("临时凭据", { exact: true })).toHaveCount(0);
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await learnerContext.close();
  }
});
