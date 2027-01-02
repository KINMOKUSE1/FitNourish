import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { api, account } from "./fixtures/records.js";
import { scenario, select } from "./fixtures/scenario.js";
test("手机分步填档可返回续填，训练与营养分别准备", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await account(page, "student");
  await page.goto("/student/profile?step=basic");
  await page.getByLabel("昵称", { exact: true }).fill("手机档案");
  await page.getByLabel("出生日期").fill("2000-03-12");
  await select(page, "性别", "女");
  await page.getByLabel("身高（cm）", { exact: true }).fill("168");
  await page.getByLabel("当前体重（kg）", { exact: true }).fill("80");
  await page.getByRole("button", { name: "保存资料", exact: true }).click();
  await expect(page.getByText("基础资料已保存", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "编辑基础资料", exact: true }).click();
  await expect(page.getByLabel("昵称", { exact: true })).toHaveValue(
    "手机档案",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /我的训练/ }).click();
  await select(page, "训练经验", "初学");
  await page.getByLabel("每周可练天数").fill("3");
  await page.getByLabel("单次时长（分钟）").fill("45");
  await page.getByLabel("训练场所").fill("健身房");
  await select(page, "日常活动水平", "轻度活动");
  await page.getByRole("button", { name: "保存资料", exact: true }).click();
  const before = await (await api(page, "GET", "/me/profile")).json();
  expect(before.training.daysPerWeek).toBe(3);
  expect(before.readiness.nutrition.ready).toBe(false);
  await page.getByRole("button", { name: /饮食习惯/ }).click();
  await page.getByLabel("饮食类型").fill("普通饮食");
  await page.getByLabel("每日餐次").fill("3");
  await select(page, "过敏情况", "无已知过敏");
  await page.getByRole("button", { name: "保存资料", exact: true }).click();
  await expect(page.getByText("饮食条件已保存", { exact: true })).toBeVisible();
  const savedDiet = (await (await api(page, "GET", "/me/profile")).json()).diet;
  expect(savedDiet).toMatchObject({
    dietType: "普通饮食",
    mealsPerDay: 3,
    allergies: "none",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("student-profile-390.png"),
    fullPage: true,
  });
});
test("独立双端验证只读档案、建议与更换教练后的私人备注隔离", async ({
  page,
  browser,
}) => {
  const context = await browser.newContext(),
    adminContext = await browser.newContext();
  try {
    const learner = await context.newPage(),
      admin = await adminContext.newPage();
    const data = await scenario(page, learner, admin);
    const path = `/coach/students/${data.student.id}/profile?relationshipId=${data.relation.id}`;
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "回归学员", exact: true }),
    ).toBeVisible();
    expect(await page.getByLabel("昵称", { exact: true }).count()).toBe(0);
    await page.getByRole("button", { name: "私人备注", exact: true }).click();
    await page.getByLabel("我的私人备注").fill("只有原教练可见");
    await page
      .getByRole("button", { name: "保存私人备注", exact: true })
      .click();
    await expect(page.getByText("备注已保存。", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "修改建议", exact: true }).click();
    await page.getByLabel("给学员的修改建议").fill("请补充训练器械");
    await page.getByLabel("建议对应步骤").selectOption("training");
    await page
      .getByRole("button", { name: "发送修改建议", exact: true })
      .click();
    await expect(
      page.getByText("建议已发送，档案仍由学员本人修改。", { exact: true }),
    ).toBeVisible();
    await learner.goto("/student/profile?advice=1");
    await expect(
      learner.getByText("请补充训练器械", { exact: true }),
    ).toBeVisible();
    expect(
      await learner.getByText("只有原教练可见", { exact: true }).count(),
    ).toBe(0);
    const nextContext = await browser.newContext();
    try {
      const next = await nextContext.newPage();
      await account(next, "coach");
      await api(next, "PUT", "/me/coach-profile", {
        displayName: "新教练",
        introduction: "新指导",
      });
      const invite = await (
        await api(next, "POST", "/invitations", {
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        })
      ).json();
      const replacement = await (
        await api(
          learner,
          "POST",
          "/invitations/accept",
          { code: invite.code, expectedRelationshipId: data.relation.id },
          randomUUID(),
        )
      ).json();
      await next.goto(
        `/coach/students/${data.student.id}/profile?relationshipId=${replacement.id}`,
      );
      await next.getByRole("button", { name: "私人备注", exact: true }).click();
      await expect(next.getByLabel("我的私人备注")).toBeEmpty();
      await page.keyboard.press("Escape");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(page.getByRole("alert")).toContainText("已无权访问");
    } finally {
      await nextContext.close();
    }
  } finally {
    await context.close();
    await adminContext.close();
  }
});
test("两台设备旧版本保存保留输入，显式载入后才能继续", async ({
  page,
  browser,
}) => {
  const person = await account(page, "student");
  const otherContext = await browser.newContext({
    storageState: await page.context().storageState(),
  });
  try {
    const other = await otherContext.newPage();
    await page.goto("/student/profile?step=basic");
    await other.goto("/student/profile?step=basic");
    await page.getByLabel("昵称", { exact: true }).fill("设备一保存");
    await other.getByLabel("昵称", { exact: true }).fill("设备二未保存");
    await page.getByRole("button", { name: "保存资料", exact: true }).click();
    await expect(
      page.getByText("基础资料已保存", { exact: true }),
    ).toBeVisible();
    await other.getByRole("button", { name: "保存资料", exact: true }).click();
    await expect(other.getByRole("alert")).toContainText("输入已保留");
    await expect(other.getByLabel("昵称", { exact: true })).toHaveValue(
      "设备二未保存",
    );
    await other
      .getByRole("button", { name: "载入已保存的资料", exact: true })
      .click();
    await expect(other.getByLabel("昵称", { exact: true })).toHaveValue(
      "设备一保存",
    );
    expect(
      (await (await api(page, "GET", "/me/profile")).json()).studentId,
    ).toBe(person.id);
  } finally {
    await otherContext.close();
  }
});
