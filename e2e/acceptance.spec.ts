import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { rebuildDemo } from "./fixtures/demo.js";
import { api } from "./fixtures/records.js";
import { select, previewDelivery } from "./fixtures/scenario.js";
import { sendMessage } from "./fixtures/ui.js";
async function login(
  page: Page,
  credentials: { email: string; password: string },
) {
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(credentials.email);
  await page.getByLabel("密码", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/(student|coach|admin)(?:[/?]|$)/);
}
test("可重建五角色主线：反馈、样例复盘、调整训练、换教练与撤权", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180000);
  const demo = rebuildDemo(),
    current = demo.createdAt.slice(0, 10),
    next = new Date(current + "T12:00:00Z");
  next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext(),
    browser.newContext(),
    browser.newContext(),
  ]);
  try {
    const [learner, coachB, admin, outsider] = await Promise.all(
      contexts.map((c) => c.newPage()),
    );
    await login(page, demo.accounts.coachA);
    await login(learner, demo.accounts.student);
    await login(coachB, demo.accounts.coachB);
    await login(admin, demo.accounts.admin);
    await login(outsider, demo.accounts.outsider);
    await page.setViewportSize({ width: 1440, height: 900 });
    const progressPath = `/coach/students/${demo.studentId}/progress?relationshipId=${demo.relationshipId}`;
    await page.goto(progressPath);
    await expect(
      page.getByRole("heading", { name: "训练与营养进度", exact: true }),
    ).toBeVisible();
    const report = await (
      await api(
        page,
        "GET",
        `/students/${demo.studentId}/progress?relationshipId=${demo.relationshipId}&days=7`,
      )
    ).json();
    expect(report.training.ended.plan.completionRate).toBeCloseTo(66.7, 1);
    await learner.goto(`/student/workouts/${demo.workoutIds[0]}`);
    await expect(
      learner
        .getByRole("group", { name: "第 1 组", exact: true })
        .getByLabel(/实际重量/),
    ).toHaveValue("40");
    await learner.reload();
    await expect(
      learner
        .getByRole("group", { name: "第 1 组", exact: true })
        .getByLabel(/实际重量/),
    ).toHaveValue("40");
    const privateChat = await (
      await api(page, "POST", "/conversations", {
        relationshipId: demo.relationshipId,
      })
    ).json();
    await page.goto(`/coach/conversations/${privateChat.id}`);
    await sendMessage(page, "这次计划我们明天继续调整");
    await learner.goto(`/student/conversations/${privateChat.id}`);
    await expect(
      learner.getByText("这次计划我们明天继续调整", { exact: true }),
    ).toBeVisible();
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await page.goto(progressPath);
    await page.getByRole("button", { name: "开始复盘", exact: true }).click();
    await page.getByText("生成设置", { exact: true }).click();
    await select(page, "生成方式", "演示样例");
    await page.getByRole("button", { name: "生成复盘", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "本阶段结论", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "去编排训练", exact: true }).click();
    await expect(page).toHaveURL(/\/coach\/drafts\//);
    const draftId = new URL(page.url()).pathname.split("/").at(-1)!;
    const before = await (
      await api(
        learner,
        "GET",
        `/students/${demo.studentId}/calendar?from=${current}&to=${tomorrow}`,
      )
    ).json();
    const value = await (await api(page, "GET", `/drafts/${draftId}`)).json();
    expect(
      (
        await api(page, "PUT", `/drafts/${draftId}`, {
          kind: "training",
          relationshipId: value.relationshipId,
          revision: value.revision,
          name: "复盘后的训练",
          startsOn: tomorrow,
          endsOn: tomorrow,
          content: {
            sessions: [
              {
                id: randomUUID(),
                day: tomorrow,
                title: "复盘训练",
                exercises: [
                  {
                    id: randomUUID(),
                    exerciseVersionId: demo.exercise.versionId,
                    sets: [{ kg: 35, reps: 10, restSeconds: 60 }],
                  },
                ],
              },
            ],
          },
        })
      ).status(),
    ).toBe(200);
    await page.goto(
      `/coach/drafts/${draftId}?replaceVersionId=${demo.trainingVersionId}`,
    );
    await previewDelivery(page);
    await page.getByRole("button", { name: "确认交付", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "查看已交付版本", exact: true }),
    ).toBeVisible();
    const after = await (
      await api(
        learner,
        "GET",
        `/students/${demo.studentId}/calendar?from=${current}&to=${tomorrow}`,
      )
    ).json();
    expect(
      after.items.filter((i: { kind: string }) => i.kind === "nutrition"),
    ).toEqual(
      before.items.filter((i: { kind: string }) => i.kind === "nutrition"),
    );
    expect(
      (
        await (
          await api(learner, "GET", `/workouts/${demo.workoutIds[0]}`)
        ).json()
      ).summary.volumeKg,
    ).toBe(760);
    const invitation = await (
      await api(coachB, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    await learner.goto(`/invite#code=${invitation.code}`);
    await learner
      .getByRole("button", { name: "确认更换指导教练", exact: true })
      .click();
    await expect(
      learner.getByRole("heading", { name: "新的指导，准备开始", exact: true }),
    ).toBeVisible();
    const active = (
      await (await api(learner, "GET", "/relationships")).json()
    ).items.find((r: { endedAt: string | null }) => !r.endedAt);
    expect(active.coachId).toBe(demo.actors.coachB.id);
    await page.goto(progressPath);
    await expect(page.getByRole("alert")).toContainText("已无权访问");
    for (const actor of [page, admin, outsider])
      expect([403, 404]).toContain(
        (
          await api(actor, "GET", `/students/${demo.studentId}/profile`)
        ).status(),
      );
    expect(
      (await api(coachB, "GET", `/workouts/${demo.workoutIds[0]}`)).status(),
    ).toBe(200);
    expect(
      (
        await api(coachB, "GET", `/plan-versions/${demo.trainingVersionId}`)
      ).status(),
    ).toBe(404);
    expect(
      (
        await (
          await api(page, "GET", `/conversations/${privateChat.id}`)
        ).json()
      ).writable,
    ).toBe(false);
    const photo = `/photos/${demo.photoId}/content?variant=original`;
    expect((await api(coachB, "GET", photo)).status()).toBe(404);
    expect(
      (
        await api(
          learner,
          "PUT",
          `/photos/${demo.photoId}/grants/${active.id}`,
          undefined,
          randomUUID(),
        )
      ).status(),
    ).toBe(200);
    expect((await api(coachB, "GET", photo)).status()).toBe(200);
    expect(
      (
        await api(
          learner,
          "DELETE",
          `/photos/${demo.photoId}/grants/${active.id}`,
        )
      ).status(),
    ).toBe(204);
    expect((await api(coachB, "GET", photo)).status()).toBe(404);
    await learner.goto("/student/calendar");
    await expect(
      learner.getByRole("heading", { name: "日历与计划", exact: true }),
    ).toBeVisible();
    expect(
      await learner.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await learner.screenshot({
      path: info.outputPath("acceptance-after-switch.png"),
      fullPage: true,
    });
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});
