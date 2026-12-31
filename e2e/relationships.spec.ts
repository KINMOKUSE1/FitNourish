import { provisionAdministrator } from "./fixtures/admin.js";
import { test, expect, type Page } from "@playwright/test";
const password = "RelationPass50!";
const email = () =>
  `relations-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
async function fillCredentials(page: Page, address: string) {
  await page.getByLabel("邮箱", { exact: true }).fill(address);
  await page.getByLabel("密码", { exact: true }).fill(password);
}
async function createCoach(page: Page, name: string) {
  const address = email();
  await page.goto("/register");
  await fillCredentials(page, address);
  await page.getByLabel("确认密码", { exact: true }).fill(password);
  await page.getByLabel("注册身份").selectOption("coach");
  await page.getByRole("button", { name: "注册账号" }).click();
  await expect(page.getByRole("status")).toHaveText("注册成功，请登录。");
  await fillCredentials(page, address);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("link", { name: "教练公开资料" }).click();
  await page.getByLabel("公开姓名").fill(name);
  await page.getByLabel("教练介绍").fill("力量与营养指导，资格为自述。");
  await page.getByRole("button", { name: "保存公开资料" }).click();
  await expect(page.getByRole("status")).toHaveText("公开资料已保存。");
}
async function invite(page: Page) {
  await page.goto("/coach/invitations");
  await page
    .getByLabel("邀请到期时间")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
  await page.getByRole("button", { name: "生成一次性邀请" }).click();
  await expect(page.getByLabel("邀请链接")).toBeVisible();
  return await page.getByLabel("邀请链接").inputValue();
}
test("教练与独立学员会话完成邀请注册、显式接受、撤销与双方解除通知", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createCoach(page, "林教练");
  const link = await invite(page);
  await page.screenshot({
    path: info.outputPath("coach-invitations-1440.png"),
    fullPage: true,
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    const student = await context.newPage();
    await student.goto(link);
    await student.getByRole("link", { name: "创建学员账号" }).click();
    await expect(student.getByLabel("注册身份")).toHaveValue("student");
    const address = email();
    await fillCredentials(student, address);
    await student.getByLabel("确认密码", { exact: true }).fill(password);
    await student.getByRole("button", { name: "注册账号" }).click();
    await expect(student.getByRole("status")).toHaveText("注册成功，请登录。");
    await fillCredentials(student, address);
    await student.getByRole("button", { name: "登录", exact: true }).click();
    await expect(
      student.getByRole("heading", { name: "林教练" }),
    ).toBeVisible();
    await student.screenshot({
      path: info.outputPath("student-invite-390.png"),
      fullPage: true,
    });
    await page.goto("/coach/relationships");
    await expect(page.getByText("暂无指导关系。")).toBeVisible();
    await student.getByRole("button", { name: "确认接受邀请" }).click();
    await expect(student.getByRole("status")).toHaveText("已加入指导关系。");
    await student.getByRole("link", { name: "查看我的教练" }).click();
    await expect(student.getByText(/^(?:状态：)?指导中/)).toBeVisible();
    await student.screenshot({
      path: info.outputPath("student-relationships-390.png"),
      fullPage: true,
    });
    await page.reload();
    await expect(page.getByText(/^(?:状态：)?指导中/)).toBeVisible();
    await page.screenshot({
      path: info.outputPath("coach-relationships-1440.png"),
      fullPage: true,
    });
    await student.getByRole("button", { name: "解除指导关系" }).click();
    await student.getByRole("button", { name: "取消解除" }).click();
    await expect(student.getByText(/^(?:状态：)?指导中/)).toBeVisible();
    await page.getByRole("button", { name: "解除指导关系" }).click();
    await page.getByRole("button", { name: "确认解除" }).click();
    await expect(page.getByText(/^(?:状态：已结束|已结束$)/)).toBeVisible();
    await student.goto("/student/notifications");
    await expect(
      student.getByRole("heading", { name: "指导关系已结束" }),
    ).toBeVisible();
    await student.goto("/student/relationships");
    await expect(student.getByText(/^(?:状态：已结束|已结束$)/)).toBeVisible();
    const revoked = await invite(page);
    await page.getByRole("button", { name: "撤销邀请" }).click();
    await expect(page.getByText(/已撤销/)).toBeVisible();
    await student.goto(revoked);
    await expect(student.getByRole("alert")).toContainText(
      "请向教练索取新邀请",
    );
    await expect(
      student.getByRole("button", { name: "确认接受邀请" }),
    ).toHaveCount(0);
    const second = await invite(page);
    await student.goto(second);
    await student.getByRole("button", { name: "确认接受邀请" }).click();
    await student.getByRole("link", { name: "查看我的教练" }).click();
    await student.getByRole("button", { name: "解除指导关系" }).click();
    await student.getByRole("button", { name: "确认解除" }).click();
    await expect(student.getByText(/^(?:状态：已结束|已结束$)/)).toHaveCount(2);
    expect(
      await student.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await context.close();
  }
});
test("已有教练学员取消更换不变，确认后仅有新现任教练", async ({
  page,
  browser,
}) => {
  await createCoach(page, "原教练");
  const original = await invite(page);
  const studentContext = await browser.newContext();
  const nextContext = await browser.newContext();
  try {
    const student = await studentContext.newPage();
    await student.goto(original);
    await student.getByRole("link", { name: "创建学员账号" }).click();
    const address = email();
    await fillCredentials(student, address);
    await student.getByLabel("确认密码", { exact: true }).fill(password);
    await student.getByRole("button", { name: "注册账号" }).click();
    await expect(student.getByRole("status")).toHaveText("注册成功，请登录。");
    await fillCredentials(student, address);
    await student.getByRole("button", { name: "登录", exact: true }).click();
    await student.getByRole("button", { name: "确认接受邀请" }).click();
    await expect(student.getByRole("status")).toHaveText("已加入指导关系。");
    const next = await nextContext.newPage();
    await createCoach(next, "新教练");
    const replacement = await invite(next);
    await student.goto(replacement);
    await expect(student.getByText(/现任教练：原教练/)).toBeVisible();
    await expect(student.getByText(/照片[须需]逐张授权/)).toBeVisible();
    await student.getByRole("link", { name: "取消", exact: true }).click();
    await expect(student.getByText(/^(?:状态：)?指导中/)).toHaveCount(1);
    await student.goto(replacement);
    await student.getByRole("button", { name: "确认接受邀请" }).click();
    await student.getByRole("link", { name: "查看我的教练" }).click();
    await expect(student.getByText(/^(?:状态：)?指导中/)).toHaveCount(1);
    await expect(student.getByText(/^(?:状态：已结束|已结束$)/)).toHaveCount(1);
    await expect(
      student.getByRole("heading", { name: "新教练" }),
    ).toBeVisible();
    await page.goto("/coach/relationships");
    await expect(page.getByText(/^(?:状态：已结束|已结束$)/)).toBeVisible();
    await student.goto("/student/notifications");
    const unread = student.getByRole("button", { name: "标为已读" });
    await expect(unread).toHaveCount(3);
    for (let remaining = 3; remaining > 0; remaining--) {
      await unread.first().click();
      await expect(unread).toHaveCount(remaining - 1);
    }
    await expect(student.getByText("已读", { exact: true })).toHaveCount(3);
  } finally {
    await studentContext.close();
    await nextContext.close();
  }
});
test("管理员只查看关系状态，不出现接受或解除写入口", async ({ page }) => {
  const administrator = provisionAdministrator();
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(administrator.email);
  await page.getByLabel("密码", { exact: true }).fill(administrator.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("link", { name: "关系状态" }).click();
  await expect(page.getByRole("heading", { name: "关系状态" })).toBeVisible();
  await expect(page.getByText(/状态：/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "解除指导关系" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "确认接受邀请" })).toHaveCount(
    0,
  );
});
