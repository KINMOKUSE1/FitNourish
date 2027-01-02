import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { account, api } from "./fixtures/records.js";

test("教练从名单按需查看双项执行，切换学员后私聊只使用新关系", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await account(page, "coach");
  expect(
    (
      await api(page, "PUT", "/me/coach-profile", {
        displayName: "教练甲",
        introduction: "演示训练与营养指导",
      })
    ).ok(),
  ).toBeTruthy();
  const students = [];
  for (const displayName of ["林晓", "陈安"]) {
    const mobile = await browser.newPage();
    try {
      const { id } = await account(mobile, "student");
      expect(
        (
          await api(mobile, "PATCH", "/me/profile", {
            revision: 0,
            basic: { displayName },
          })
        ).ok(),
      ).toBeTruthy();
      const invite = await (
        await api(page, "POST", "/invitations", {
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        })
      ).json();
      const rel = await (
        await api(
          mobile,
          "POST",
          "/invitations/accept",
          { code: invite.code, expectedRelationshipId: null },
          randomUUID(),
        )
      ).json();
      students.push({ id, relation: rel.id });
    } finally {
      await mobile.close();
    }
  }
  await page.goto("/coach/students");
  await page.getByRole("button", { name: "查看林晓的执行明细" }).click();
  await expect(page.getByText("无计划训练", { exact: true })).toBeVisible();
  await expect(page.getByText("无计划餐日", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "林晓", exact: true }).click();
  await expect(page.getByRole("heading", { name: "学员概览" })).toBeVisible();
  await page.getByRole("button", { name: /切换学员/ }).click();
  await page.getByRole("option", { name: /陈安/ }).click();
  const target = students[1];
  await expect(page).toHaveURL(
    new RegExp(
      "/coach/students/" +
        target.id +
        "/overview\\?relationshipId=" +
        target.relation +
        "$",
    ),
  );
  await expect(page.getByText("林晓", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "切换学员，当前：陈安", exact: true }),
  ).toBeVisible();
  const request = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/v1/conversations"),
  );
  await page.getByRole("button", { name: "打开私聊" }).click();
  expect((await request).postDataJSON().relationshipId).toBe(target.relation);
  await page.locator("textarea").fill("这周训练和饮食记录都方便填写吗？");
  await page.getByRole("button", { name: "发送消息", exact: true }).click();
  await expect(
    page.getByText("这周训练和饮食记录都方便填写吗？", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("coach-thread-1440.png") });
});
