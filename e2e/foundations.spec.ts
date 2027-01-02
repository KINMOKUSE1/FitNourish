import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173";
const headers = { Origin: new URL(base).origin, "X-FitNourish-Request": "web" };
async function api(
  page: Page,
  method: string,
  path: string,
  data?: object,
  extra?: Record<string, string>,
) {
  return page.request.fetch(new URL(`/api/v1${path}`, base).href, {
    method,
    data,
    headers: { ...headers, ...extra },
  });
}
async function create(page: Page, role: "coach" | "student") {
  const email = `foundation-${randomUUID()}@example.com`,
    password = "Foundation52!";
  const result = await api(page, "POST", "/accounts", {
    email,
    password,
    role,
  });
  expect(result.status()).toBe(201);
  expect(
    (
      await api(page, "POST", "/sessions", { email, password, remember: false })
    ).status(),
  ).toBe(200);
  return (await result.json()) as { id: string };
}
async function measure(page: Page, value: string, time: string) {
  await page.getByRole("button", { name: "记录", exact: true }).click();
  await page.getByLabel("体重数值", { exact: true }).fill(value);
  await page.getByLabel("测量时间").fill(time);
  const done = page.waitForResponse(
    (r) => r.url().includes("/measurements") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "保存测量", exact: true }).click();
  expect((await done).status()).toBe(201);
  await expect(page.getByText("测量已保存", { exact: true })).toBeVisible();
}
test("手机测量补录保持76kg，阶段进度40%，教练只读且解绑后不可访问", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const student = await create(page, "student");
  await page.goto("/student/body");
  await measure(page, "80", "2026-01-01T10:00");
  await page.getByRole("tab", { name: "阶段目标", exact: true }).click();
  await page
    .getByRole("button", { name: /开始.*阶段|设定.*目标|新建.*目标/ })
    .click();
  await page.getByLabel("这一阶段想做到什么").fill("减脂阶段");
  await page.getByLabel(/目标体重/).fill("70");
  await page.getByLabel("开始日期", { exact: true }).fill("2026-01-01");
  await page.getByRole("button", { name: "开始这一阶段", exact: true }).click();
  await expect(page.getByText("目标阶段已保存", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "体测记录", exact: true }).click();
  await measure(page, "76", "2026-01-03T10:00");
  await measure(page, "78", "2026-01-02T10:00");
  await expect(page.getByText("40%", { exact: true })).toBeVisible();
  expect(
    (await (await api(page, "GET", "/me/profile")).json()).basic.weightKg,
  ).toBe(76);
  await expect(
    page.getByRole("img", { name: /体重.*趋势图/ }).locator("svg"),
  ).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("student-body-390.png"),
    fullPage: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  try {
    const coach = await context.newPage();
    await create(coach, "coach");
    await api(coach, "PUT", "/me/coach-profile", {
      displayName: "测量教练",
      introduction: "查看记录",
    });
    const invitation = await (
      await api(coach, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const bound = await api(
      page,
      "POST",
      "/invitations/accept",
      { code: invitation.code, expectedRelationshipId: null },
      { "Idempotency-Key": randomUUID() },
    );
    expect(bound.status()).toBe(201);
    const relation = await bound.json();
    await coach.goto(
      `/coach/students/${student.id}/body?relationshipId=${relation.id}`,
    );
    await expect(coach.getByText("40%", { exact: true })).toBeVisible();
    await expect(
      coach.getByRole("button", { name: "更正", exact: true }),
    ).toHaveCount(0);
    await coach.screenshot({
      path: info.outputPath("coach-body-1440.png"),
      fullPage: true,
    });
    expect(
      (
        await api(page, "POST", `/relationships/${relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await coach.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(coach.getByRole("alert")).toContainText("已无权访问");
    await expect(coach.getByText("40%", { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("管理员界面维护公共库，旧版可见、停用不进入新选择，食物状态不可重复", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60_000);
  const admin = provisionAdministrator();
  expect(
    (
      await api(page, "POST", "/sessions", { ...admin, remember: false })
    ).status(),
  ).toBe(200);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/admin/library/exercises");
  const name = `浏览器动作-${randomUUID()}`;
  await page.getByRole("button", { name: "新增动作", exact: true }).click();
  await page.getByLabel("动作名称", { exact: true }).fill(name);
  await page.getByLabel("训练部位", { exact: true }).fill("核心");
  await page.getByLabel("所需器械（无器械填徒手）").fill("瑜伽垫");
  await page.getByLabel("计量类型").selectOption("timed");
  await page
    .getByLabel("动作说明", { exact: true })
    .fill("原始说明，保持自然呼吸");
  await page.getByRole("button", { name: "创建动作", exact: true }).click();
  await expect(
    page.getByText("条目已保存，历史版本已保留。", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("名称搜索").fill(name);
  await page.getByRole("button", { name: "搜索与筛选" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "编辑", exact: true }).click();
  await page.getByLabel("供新选择使用").uncheck();
  await page.getByLabel("动作说明", { exact: true }).fill("修改后的说明");
  await page.getByRole("button", { name: "保存新版本" }).click();
  await expect(
    page.getByText("当前版本 2 · 已停用", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "版本历史" }).click();
  await expect(
    page.getByText("原始说明，保持自然呼吸", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("admin-exercise-versions-1440.png"),
    fullPage: true,
  });
  const context = await browser.newContext();
  try {
    const learner = await context.newPage();
    await create(learner, "student");
    const picker = await api(
      learner,
      "GET",
      `/library/exercises?search=${encodeURIComponent(name)}`,
    );
    expect((await picker.json()).items).toHaveLength(0);
  } finally {
    await context.close();
  }
  await page.goto("/admin/library/foods");
  await page.getByRole("button", { name: "新增食物", exact: true }).click();
  const food = `浏览器米饭-${randomUUID()}`;
  const fill = async () => {
    await page.getByLabel("食物名称", { exact: true }).fill(food);
    await page.getByLabel("食物分类", { exact: true }).fill("主食");
    await page.getByLabel("生熟状态", { exact: true }).selectOption("raw");
    for (const [label, value] of [
      ["能量（kcal）", "350"],
      ["蛋白质（g）", "7"],
      ["脂肪（g）", "1"],
      ["碳水化合物（g）", "78"],
    ])
      await page.getByLabel(label, { exact: true }).fill(value);
    await page.getByLabel("数据来源", { exact: true }).fill("虚构教学数据");
    await page.getByLabel("自编教学示例", { exact: true }).check();
  };
  await fill();
  await page.getByRole("button", { name: "创建食物", exact: true }).click();
  await expect(
    page.getByText("条目已保存，历史版本已保留。", { exact: true }),
  ).toBeVisible();
  await fill();
  await page.getByRole("button", { name: "创建食物", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("同名、同生熟状态");
  await page.getByLabel("生熟状态", { exact: true }).selectOption("cooked");
  await page.getByRole("button", { name: "创建食物", exact: true }).click();
  await expect(
    page.getByText("条目已保存，历史版本已保留。", { exact: true }),
  ).toBeVisible();
});
