import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";

const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:5173";
const headers = { Origin: new URL(base).origin, "X-FitNourish-Request": "web" };
const password = "ProfilePass51!";
async function api(
  page: Page,
  method: string,
  path: string,
  data?: object,
  extraHeaders?: Record<string, string>,
) {
  return page.request.fetch(new URL(`/api/v1${path}`, base).href, {
    method,
    data,
    headers: { ...headers, ...extraHeaders },
  });
}
async function create(page: Page, role: "coach" | "student", name = "教练") {
  const email = `profile-${randomUUID()}@example.com`;
  const result = await api(page, "POST", "/accounts", {
    email,
    password,
    role,
  });
  expect(result.status()).toBe(201);
  const account = (await result.json()) as { id: string };
  expect(
    (
      await api(page, "POST", "/sessions", { email, password, remember: false })
    ).status(),
  ).toBe(200);
  if (role === "coach")
    expect(
      (
        await api(page, "PUT", "/me/coach-profile", {
          displayName: name,
          introduction: "训练与营养指导",
        })
      ).status(),
    ).toBe(200);
  return { ...account, email };
}
async function bind(coach: Page, student: Page) {
  const invitation = await api(coach, "POST", "/invitations", {
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  });
  expect(invitation.status()).toBe(201);
  const { code } = (await invitation.json()) as { code: string };
  const result = await api(
    student,
    "POST",
    "/invitations/accept",
    { code, expectedRelationshipId: null },
    { "Idempotency-Key": randomUUID() },
  );
  expect(result.status()).toBe(201);
  return (await result.json()) as { id: string };
}
async function saveStep(page: Page) {
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/me/profile") &&
      r.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "保存本步" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole("status")).toHaveText("本步已保存。");
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("手机分步填档可跳过续填，训练与营养分别准备", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const student = await create(page, "student");
  await page.goto("/student");
  await page.getByRole("link", { name: "开始填写档案" }).click();
  await page.getByLabel("昵称", { exact: true }).fill("小林的手机档案");
  await page.getByLabel("出生日期").fill("2000-03-12");
  await page.getByLabel("性别", { exact: true }).selectOption("female");
  await page.getByLabel("身高（cm）", { exact: true }).fill("168");
  await page.getByLabel("当前体重（kg）", { exact: true }).fill("80");
  await saveStep(page);
  await page.getByRole("button", { name: "目标", exact: true }).click();
  await page.getByLabel("主要目标", { exact: true }).fill("改善体能");
  await page.getByLabel("目标体重（kg，选填）", { exact: true }).fill("70");
  await saveStep(page);
  await page.getByRole("button", { name: "训练条件", exact: true }).click();
  await page.getByLabel("训练经验", { exact: true }).selectOption("beginner");
  await page.getByLabel("每周可练天数", { exact: true }).fill("3");
  await page.getByLabel("单次时长（分钟）", { exact: true }).fill("45");
  await page.getByLabel("训练场所", { exact: true }).fill("家中");
  await page.getByLabel("日常活动水平", { exact: true }).selectOption("light");
  await page.getByRole("checkbox", { name: "周一", exact: true }).check();
  await saveStep(page);
  await page.getByRole("button", { name: "健康限制", exact: true }).click();
  await page.getByLabel("伤病或运动限制", { exact: true }).selectOption("none");
  await saveStep(page);
  await expect(
    page.getByText("训练资料：已齐全", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("营养资料：尚缺 3 项", { exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("student-profile-incomplete-390.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "暂时跳过，返回首页" }).click();
  await page.getByRole("button", { name: "退出登录" }).click();
  await page.getByLabel("邮箱", { exact: true }).fill(student.email);
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("link", { name: "继续填写档案" }).click();
  await page.getByRole("button", { name: "基础资料", exact: true }).click();
  await expect(page.getByLabel("昵称", { exact: true })).toHaveValue(
    "小林的手机档案",
  );
  await expect(page.getByLabel("当前体重（kg）", { exact: true })).toHaveValue(
    "80",
  );
  await page.getByRole("button", { name: "饮食条件", exact: true }).click();
  await page.getByLabel("饮食类型", { exact: true }).fill("普通饮食");
  await page.getByLabel("每日餐次", { exact: true }).fill("3");
  await page.getByLabel("过敏情况", { exact: true }).selectOption("none");
  await saveStep(page);
  await expect(
    page.getByText("营养资料：已齐全", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/档案完成度：15\/15/)).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("student-profile-complete-390.png"),
    fullPage: true,
  });
});

test("独立教练学员会话验证只读档案、建议和换教练私人备注隔离", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const studentContext = await browser.newContext({
    baseURL: base,
    viewport: { width: 390, height: 844 },
  });
  const nextContext = await browser.newContext({
    baseURL: base,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const student = await studentContext.newPage();
    const next = await nextContext.newPage();
    await create(page, "coach", "原教练");
    const learner = await create(student, "student");
    await create(next, "coach", "新教练");
    const original = await bind(page, student);
    const seeded = await api(student, "PATCH", "/me/profile", {
      revision: 0,
      ...{
        basic: {
          displayName: "本人自述昵称",
          birthDate: "2000-01-01",
          sex: "female",
          heightCm: 168,
          weightKg: 80,
        },
        goal: { primaryGoal: "提升体能" },
        training: {
          experience: "beginner",
          daysPerWeek: 3,
          sessionMinutes: 45,
          location: "家中",
          activityLevel: "light",
        },
        health: { status: "none" },
      },
    });
    expect(seeded.status()).toBe(200);
    await page.goto("/coach/relationships");
    await page.getByRole("link", { name: "查看学员档案" }).click();
    await expect(page.getByRole("heading", { name: "学员档案（只读）" })).toBeVisible();
    await expect(page.getByText("本人自述昵称", { exact: true })).toBeVisible();
    await expect(page.getByLabel("昵称", { exact: true })).toHaveCount(0);
    await page
      .getByLabel("我的私人备注", { exact: true })
      .fill("仅原教练保留的私人观察");
    const note = page.waitForResponse(
      (r) =>
        r.url().includes("/private-note") && r.request().method() === "PUT",
    );
    await page.getByRole("button", { name: "保存私人备注" }).click();
    expect((await note).status()).toBe(200);
    await expect(page.getByRole("status")).toHaveText(
      "私人备注已保存，仅你可见。",
    );
    await page.getByLabel("给学员的修改建议").fill("请核对每周可练天数");
    await page.getByLabel("建议对应步骤").selectOption("training");
    await page.getByRole("button", { name: "发送修改建议" }).click();
    await expect(
      page.getByText("建议已发送，档案仍由学员本人修改。", { exact: true }),
    ).toBeVisible();
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath("coach-student-profile-1440.png"),
      fullPage: true,
    });
    await student.goto("/student/notifications");
    await student.getByRole("link", { name: "查看档案建议" }).click();
    await expect(
      student.getByText("请核对每周可练天数", { exact: true }),
    ).toBeVisible();
    await expect(
      student.getByLabel("我的私人备注", { exact: true }),
    ).toHaveCount(0);
    await expect(
      student.getByText("仅原教练保留的私人观察", { exact: true }),
    ).toHaveCount(0);
    await student.getByRole("link", { name: "去补充训练条件" }).click();
    await student.getByLabel("每周可练天数", { exact: true }).fill("4");
    await saveStep(student);
    await student.screenshot({
      path: info.outputPath("student-profile-advice-390.png"),
      fullPage: true,
    });
    await student.goto("/student/relationships");
    await student.getByRole("button", { name: "解除指导关系" }).click();
    await student.getByRole("button", { name: "确认解除" }).click();
    await expect(student.getByText(/状态：已结束/)).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(page.getByRole("alert")).toContainText(
      "内容不存在或已无权访问",
    );
    await expect(page.getByText("本人自述昵称", { exact: true })).toHaveCount(
      0,
    );
    await bind(next, student);
    await next.goto("/coach/relationships");
    await next.getByRole("link", { name: "查看学员档案" }).click();
    await expect(next.getByRole("heading", { name: "学员档案（只读）" })).toBeVisible();
    await expect(next.getByLabel("我的私人备注", { exact: true })).toHaveValue(
      "",
    );
    const denied = await api(
      next,
      "GET",
      `/relationships/${original.id}/private-note`,
    );
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toContain("仅原教练保留的私人观察");
    expect(
      (await api(page, "GET", `/students/${learner.id}/profile`)).status(),
    ).toBe(404);
    await page.goto("/coach/relationships");
    await page.getByRole("link", { name: "我的私人备注", exact: true }).click();
    await expect(page.getByLabel("我的私人备注", { exact: true })).toHaveValue(
      "仅原教练保留的私人观察",
    );
  } finally {
    await studentContext.close();
    await nextContext.close();
  }
});

test("两台设备的旧版本保存保留输入，显式重新载入后才可继续", async ({
  page,
  browser,
}) => {
  const learner = await create(page, "student");
  const otherContext = await browser.newContext({
    baseURL: base,
    viewport: { width: 390, height: 844 },
  });
  try {
    const other = await otherContext.newPage();
    expect(
      (
        await api(other, "POST", "/sessions", {
          email: learner.email,
          password,
          remember: false,
        })
      ).status(),
    ).toBe(200);
    await page.goto("/student/profile?step=basic");
    await other.goto("/student/profile?step=basic");
    await other.getByLabel("昵称", { exact: true }).fill("第二台设备输入");
    await page.getByLabel("昵称", { exact: true }).fill("第一台设备保存");
    await saveStep(page);
    await other.getByRole("button", { name: "保存本步" }).click();
    await expect(other.getByText(/已有新的版本。输入已保留/)).toBeVisible();
    await expect(other.getByLabel("昵称", { exact: true })).toHaveValue(
      "第二台设备输入",
    );
    other.once("dialog", (dialog) => void dialog.accept());
    await other.getByRole("button", { name: "重新载入已保存版本" }).click();
    await expect(other.getByLabel("昵称", { exact: true })).toHaveValue(
      "第一台设备保存",
    );
    await other
      .getByLabel("昵称", { exact: true })
      .fill("第二台设备确认的新值");
    await saveStep(other);
    await noOverflow(other);
  } finally {
    await otherContext.close();
  }
});
