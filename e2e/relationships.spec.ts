import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { api, account } from "./fixtures/records.js";
async function invitation(page: import("@playwright/test").Page) {
  const response = await api(page, "POST", "/invitations", {
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  });
  expect(response.status()).toBe(201);
  return response.json();
}
test("教练与独立学员完成邀请注册、显式接受、撤销与解除通知", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60000);
  await account(page, "coach");
  await api(page, "PUT", "/me/coach-profile", {
    displayName: "林教练",
    introduction: "训练与营养指导",
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    const student = await context.newPage(),
      invite = await invitation(page);
    await student.goto(`/invite#code=${invite.code}`);
    await student
      .getByRole("link", { name: "创建学员账号", exact: true })
      .click();
    const email = `invite-${randomUUID()}@example.com`,
      password = "InvitePass123!";
    await student.getByLabel("邮箱", { exact: true }).fill(email);
    await student.getByLabel("密码", { exact: true }).fill(password);
    await student.getByLabel("确认密码", { exact: true }).fill(password);
    await student
      .getByRole("button", { name: "创建账号", exact: true })
      .click();
    await expect(
      student.getByText("注册成功，请登录", { exact: true }),
    ).toBeVisible();
    await student.getByLabel("邮箱", { exact: true }).fill(email);
    await student.getByLabel("密码", { exact: true }).fill(password);
    await student.getByRole("button", { name: "登录", exact: true }).click();
    await expect(
      student.getByRole("heading", { name: "林教练", exact: true }),
    ).toBeVisible();
    expect(
      (await (await api(student, "GET", "/relationships")).json()).items,
    ).toHaveLength(0);
    await student
      .getByRole("button", { name: "确认加入指导", exact: true })
      .click();
    await student
      .getByRole("link", { name: "先看看我的教练", exact: true })
      .click();
    await expect(
      student.getByRole("heading", { name: "林教练", exact: true }),
    ).toBeVisible();
    await student
      .getByRole("button", { name: "结束这段指导", exact: true })
      .click();
    await student
      .getByRole("button", { name: "继续指导", exact: true })
      .click();
    await expect(
      student.getByRole("heading", { name: "林教练", exact: true }),
    ).toBeVisible();
    await student
      .getByRole("button", { name: "结束这段指导", exact: true })
      .click();
    await student
      .getByRole("button", { name: "确认结束指导", exact: true })
      .click();
    await expect(
      student.getByText("指导已结束，个人记录仍然保留", { exact: true }),
    ).toBeVisible();
    const revoked = await invitation(page);
    expect(
      (await api(page, "DELETE", `/invitations/${revoked.id}`)).status(),
    ).toBe(204);
    await student.goto(`/invite#code=${revoked.code}`);
    await expect(student.getByRole("alert")).toContainText(
      "请向教练索取新邀请",
    );
    await student.goto("/student/notifications");
    await expect(
      student.getByRole("heading", { name: "这段指导已结束", exact: true }),
    ).toBeVisible();
    await student.screenshot({
      path: info.outputPath("student-invitation-notices.png"),
      fullPage: true,
    });
  } finally {
    await context.close();
  }
});
test("已有教练学员取消更换不变，确认后仅有新现任教练", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  await account(page, "coach");
  await api(page, "PUT", "/me/coach-profile", {
    displayName: "原教练",
    introduction: "原指导",
  });
  const first = await invitation(page),
    studentContext = await browser.newContext(),
    nextContext = await browser.newContext();
  try {
    const student = await studentContext.newPage(),
      next = await nextContext.newPage();
    await account(student, "student");
    const original = await (
      await api(
        student,
        "POST",
        "/invitations/accept",
        { code: first.code, expectedRelationshipId: null },
        randomUUID(),
      )
    ).json();
    await account(next, "coach");
    await api(next, "PUT", "/me/coach-profile", {
      displayName: "新教练",
      introduction: "新指导",
    });
    const replacement = await invitation(next);
    await student.goto(`/invite#code=${replacement.code}`);
    await expect(student.getByText("原教练", { exact: true })).toBeVisible();
    await student.getByRole("link", { name: "暂不加入", exact: true }).click();
    expect(
      (await (await api(student, "GET", "/relationships")).json()).items.filter(
        (r: { endedAt: string | null }) => !r.endedAt,
      ),
    ).toHaveLength(1);
    await student.goto(`/invite#code=${replacement.code}`);
    await student
      .getByRole("button", { name: "确认更换指导教练", exact: true })
      .click();
    await student
      .getByRole("link", { name: "先看看我的教练", exact: true })
      .click();
    await expect(
      student.getByRole("heading", { name: "新教练", exact: true }),
    ).toBeVisible();
    const relations = (
      await (await api(student, "GET", "/relationships")).json()
    ).items;
    expect(
      relations.filter((r: { endedAt: string | null }) => !r.endedAt),
    ).toHaveLength(1);
    expect(
      relations.find((r: { id: string }) => r.id === original.id).endedAt,
    ).toBeTruthy();
    await student.goto("/student/notifications");
    await student
      .getByRole("button", { name: "标为已读", exact: true })
      .first()
      .click();
    await expect(
      student.getByText("已读", { exact: true }).first(),
    ).toBeVisible();
  } finally {
    await studentContext.close();
    await nextContext.close();
  }
});
