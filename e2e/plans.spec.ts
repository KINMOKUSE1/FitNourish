import { test, expect } from "@playwright/test";
import {
  scenario,
  draft,
  deliver,
  after,
  previewDelivery,
} from "./fixtures/scenario.js";
import { api, today } from "./fixtures/records.js";
test("营养草稿修改份量、复制日期与交付后实绩为空", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60000);
  const learnerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    }),
    adminContext = await browser.newContext();
  try {
    const learner = await learnerContext.newPage(),
      data = await scenario(page, learner, await adminContext.newPage());
    const value = await draft(page, data, "nutrition", [after(1), after(2)]);
    await page.goto(`/coach/drafts/${value.id}`);
    await page.getByRole("button", { name: "计划设置", exact: true }).click();
    await page.getByLabel("结束日期", { exact: true }).fill(after(3));
    await page.getByRole("button", { name: "应用更改", exact: true }).click();
    await page.getByLabel(/份量（g）/).fill("150");
    await page.getByRole("button", { name: "保存草稿", exact: true }).click();
    await expect(page.getByText(/草稿已保存/)).toBeVisible();
    const saved = await (await api(page, "GET", `/drafts/${value.id}`)).json();
    expect(saved.content.days[0].meals[0].items[0].grams).toBe(150);
    expect(saved.content.days[1].meals[0].items[0].grams).toBe(200);
    await page.getByRole("button", { name: "营养日操作", exact: true }).click();
    await page
      .getByRole("menuitem", { name: "复制到其他日期", exact: true })
      .click();
    await expect(page.getByLabel("复制目标日期", { exact: true })).toHaveValue(
      after(3),
    );
    await page
      .getByRole("button", { name: "复制到此日期", exact: true })
      .click();
    await expect(
      page.getByText(`已复制到 ${after(3)}`, { exact: false }),
    ).toBeVisible();
    const copied = await (await api(page, "GET", `/drafts/${value.id}`)).json();
    expect(copied.content.days).toHaveLength(3);
    const source = copied.content.days.find(
      (d: { day: string }) => d.day === after(1),
    );
    const target = copied.content.days.find(
      (d: { day: string }) => d.day === after(3),
    );
    expect(target.meals[0].items[0].grams).toBe(150);
    expect(target.id).not.toBe(source.id);
    expect(target.meals[0].id).not.toBe(source.meals[0].id);
    await previewDelivery(page);
    await page.screenshot({ path: info.outputPath("nutrition-preview.png") });
    expect(saved.publishedVersionId).toBeNull();
    await page.getByRole("button", { name: "确认交付", exact: true }).click();
    await expect(
      page.getByText("计划已交付。已交付内容保持只读。", { exact: true }),
    ).toBeVisible();
    await learner.goto(`/student/calendar?day=${after(1)}`);
    await expect(learner.getByText("早餐", { exact: true })).toBeVisible();
    const intake = await (
      await api(
        learner,
        "GET",
        `/students/${data.student.id}/nutrition-days/${after(1)}`,
      )
    ).json();
    expect(intake.actual).toBeNull();
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await learnerContext.close();
    await adminContext.close();
  }
});
test("同日两次训练交付，学员日历及交付时档案快照贯通", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const learnerContext = await browser.newContext(),
    adminContext = await browser.newContext();
  try {
    const learner = await learnerContext.newPage(),
      data = await scenario(page, learner, await adminContext.newPage());
    const value = await draft(page, data, "training", [after(1), after(1)]);
    value.content.sessions[0].title = "上午训练";
    value.content.sessions[1].title = "下午训练";
    const changed = await (
      await api(page, "PUT", `/drafts/${value.id}`, {
        kind: "training",
        relationshipId: value.relationshipId,
        revision: value.revision,
        name: value.name,
        startsOn: value.startsOn,
        endsOn: value.endsOn,
        content: value.content,
      })
    ).json();
    await page.goto(`/coach/drafts/${value.id}`);
    await previewDelivery(page);
    await expect(page.getByText("安排已预览", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "确认交付", exact: true }).click();
    await page
      .getByRole("link", { name: "查看已交付版本", exact: true })
      .click();
    await expect(page).toHaveURL(/\/coach\/plan-versions\//);
    const versionId = new URL(page.url()).pathname.split("/").at(-1)!;
    await learner.goto(`/student/calendar?day=${after(1)}`);
    await expect(
      learner.getByRole("heading", { name: "上午训练", exact: true }),
    ).toBeVisible();
    await expect(
      learner.getByRole("heading", { name: "下午训练", exact: true }),
    ).toBeVisible();
    const profile = await (await api(learner, "GET", "/me/profile")).json();
    await api(learner, "PATCH", "/me/profile", {
      revision: profile.revision,
      basic: { displayName: "之后改名" },
    });
    const version = await (
      await api(page, "GET", `/plan-versions/${versionId}`)
    ).json();
    expect(version.profileSnapshot.basic.displayName).toBe("回归学员");
    expect(version.workouts).toHaveLength(2);
  } finally {
    await learnerContext.close();
    await adminContext.close();
  }
});
