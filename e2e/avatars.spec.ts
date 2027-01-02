import { test, expect } from "@playwright/test";
import { api, account } from "./fixtures/records.js";

test("双端头像上传重试、替换清除、邀请预览及解绑失权", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const student = await account(page, "student");
  const coachContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  try {
    const coach = await coachContext.newPage();
    await account(coach, "coach");
    expect(
      (
        await api(coach, "PUT", "/me/coach-profile", {
          displayName: "头像教练",
          introduction: "可选头像",
        })
      ).status(),
    ).toBe(200);
    await coach.goto("/coach/profile");
    await expect(
      coach.getByRole("heading", { name: "可选头像", exact: true }),
    ).toBeVisible({ timeout: 5000 });
    await coach.getByLabel("头像文件").setInputFiles("fixtures/progress.png");
    await coach.getByRole("button", { name: "保存头像", exact: true }).click();
    await expect(
      coach.getByRole("img", { name: "头像", exact: true }),
    ).toBeVisible();
    const invitation = await (
      await api(coach, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    await page.goto(`/invite#code=${encodeURIComponent(invitation.code)}`);
    await expect(
      page.getByRole("img", { name: "邀请教练头像", exact: true }),
    ).toBeVisible();
    // Accept through the same public endpoint; the avatar is still read through the UI.
    const relation = await (
      await api(
        page,
        "POST",
        "/invitations/accept",
        { code: invitation.code, expectedRelationshipId: null },
        crypto.randomUUID(),
      )
    ).json();
    await page.goto("/student/profile");
    await page.getByRole("button", { name: "更换头像", exact: true }).click();
    let dropped = false;
    const keys: (string | undefined)[] = [];
    await page.route("**/api/v1/me/avatar", async (route) => {
      if (route.request().method() === "PUT") {
        keys.push(route.request().headers()["idempotency-key"]);
        if (!dropped) {
          dropped = true;
          await route.abort("connectionfailed");
          return;
        }
      }
      await route.continue();
    });
    await page.getByLabel(/头像文件/).setInputFiles("fixtures/progress.png");
    await page.getByRole("button", { name: "保存头像", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("无法连接服务");
    await page.getByRole("button", { name: "保存头像", exact: true }).click();
    await expect(
      page.getByRole("img", { name: "头像", exact: true }),
    ).toBeVisible();
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    const first = await (
      await api(page, "GET", `/accounts/${student.id}/avatar`)
    ).json();
    await page.getByLabel(/头像文件/).setInputFiles("fixtures/progress.png");
    await page.getByRole("button", { name: "保存头像", exact: true }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "头像已保存" }),
    ).toBeVisible();
    const replacement = await (
      await api(page, "GET", `/accounts/${student.id}/avatar`)
    ).json();
    expect(replacement.id).not.toBe(first.id);
    expect(
      (await api(page, "GET", `/avatars/${first.id}/content`)).status(),
    ).toBe(404);
    await coach.goto(
      `/coach/students/${student.id}/profile?relationshipId=${relation.id}`,
    );
    await expect(
      coach.getByRole("img", { name: "头像", exact: true }),
    ).toBeVisible();
    await coach.screenshot({
      path: info.outputPath("coach-avatar-1440.png"),
      fullPage: true,
    });
    await page.screenshot({
      path: info.outputPath("student-avatar-390.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "清除头像", exact: true }).click();
    await expect(page.getByText("暂无头像", { exact: true })).toBeVisible();
    expect(
      (await api(coach, "GET", `/avatars/${replacement.id}/content`)).status(),
    ).toBe(404);
    expect(
      (
        await api(page, "POST", `/relationships/${relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await coach.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(
      coach.getByRole("img", { name: "头像", exact: true }),
    ).toHaveCount(0);
  } finally {
    await coachContext.close();
  }
});
