import { test, expect, type Page } from "@playwright/test";
import { rebuildDemo } from "./fixtures/demo.js";
async function login(
  page: Page,
  credentials: { email: string; password: string },
) {
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(credentials.email);
  await page.getByLabel("密码", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
test("学员手机全部导航页面可直达且没有横向溢出或运行错误", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const demo = rebuildDemo();
  const exceptions: string[] = [];
  page.on("pageerror", (error) => exceptions.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, demo.accounts.student);
  const routes = [
    ["", /今天的安排|你好，/],
    ["calendar", /日历/],
    ["progress", "我的进度"],
    ["workouts", "训练记录"],
    ["nutrition", "饮食日志"],
    ["meals", "饮食记录"],
    ["body", "体测与目标"],
    ["photos", "进度照片"],
    ["profile", "个人资料"],
    ["relationships", "我的教练"],
    ["messages", "消息"],
    ["notifications", "通知"],
    ["account", "账号与设置"],
    ["library/exercises", "动作库"],
    ["library/foods", "食物库"],
  ] as const;
  for (const [path, title] of routes) {
    await page.goto(`/student/${path}`);
    await expect(
      page
        .getByRole("heading", { name: title, exact: typeof title === "string" })
        .first(),
    ).toBeVisible();
    await expect(
      page.getByText("Unexpected Application Error!", { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".student-app")).toHaveCSS("--primary", "#bb3d21");
    await expect(page.locator(".student-app .legacy")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    ).toBe(true);
    if (["", "progress", "profile", "messages"].includes(path))
      await page.screenshot({
        path: info.outputPath(`mobile-${path || "today"}.png`),
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("/student/progress");
  await expect(
    page.getByRole("heading", { name: "我的进度", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(exceptions).toEqual([]);
});
test("教练主要业务导航可直达并保留双侧栏上下文", async ({ page }, info) => {
  test.setTimeout(90000);
  const demo = rebuildDemo();
  const exceptions: string[] = [];
  page.on("pageerror", (error) => exceptions.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, demo.accounts.coachA);
  for (const path of [
    "/coach",
    "/coach/students",
    "/coach/messages",
    "/coach/templates",
    "/coach/library/exercises",
    "/coach/library/foods",
    ...[
      "overview",
      "plans",
      "workouts",
      "nutrition",
      "meals",
      "progress",
      "body",
      "photos",
      "profile",
    ].map(
      (section) =>
        `/coach/students/${demo.studentId}/${section}?relationshipId=${demo.relationshipId}`,
    ),
  ]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expect(
      page.getByText("Unexpected Application Error!", { exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    ).toBe(true);
  }
  expect(exceptions).toEqual([]);
  await page.screenshot({
    path: info.outputPath("coach-profile.png"),
    fullPage: true,
  });
});
