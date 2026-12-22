import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { rebuildDemo } from "./fixtures/demo.js";
import { api } from "./fixtures/records.js";
import type { components } from "../frontend/src/api.generated.js";

async function login(page: Page, credentials: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("邮箱").fill(credentials.email);
  await page.getByLabel("密码").fill(credentials.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("可重建五角色主线：历史依据、反馈、样例复盘、次日仅调整训练、换教练及撤权", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const demo = rebuildDemo();
  const current = demo.createdAt.slice(0, 10);
  const next = new Date(current + "T12:00:00Z"); next.setUTCDate(next.getUTCDate() + 1);
  const tomorrow = next.toISOString().slice(0, 10);
  await page.setViewportSize({ width: 1440, height: 900 });
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width: 390, height: 844 } }),
    browser.newContext({ viewport: { width: 1440, height: 900 } }),
    browser.newContext(), browser.newContext(),
  ]);
  try {
    const [learner, coachB, admin, outsider] = await Promise.all(contexts.map(context => context.newPage()));
    await login(page, demo.accounts.coachA);
    await login(learner, demo.accounts.student);
    await login(coachB, demo.accounts.coachB);
    await login(admin, demo.accounts.admin);
    await login(outsider, demo.accounts.outsider);
    const progressPath = `/coach/students/${demo.studentId}/progress?relationshipId=${demo.relationshipId}`;
    await page.goto(progressPath);
    await expect(page.getByRole("region", { name: "历史训练完成情况" })).toContainText("完成率 66.7%");
    await expect(page.getByRole("region", { name: "历史营养比较" })).toContainText("记录齐全 1/2");
    await noOverflow(page);
    await learner.goto(`/student/workouts/${demo.workoutIds[0]}`);
    await expect(learner.getByText(/实际容量 760 kg/)).toBeVisible();
    await expect(learner.getByText(/已保存 2 \/ 3 组/)).toBeVisible();
    await learner.reload();
    await expect(learner.getByRole("group", { name: "第 1 组" }).getByLabel("实际重量（kg）")).toHaveValue("40");
    await noOverflow(learner);
    await learner.screenshot({ path: info.outputPath("acceptance-workout-390.png"), fullPage: true });
    const feedback = await (await api(page, "POST", "/conversations", { workoutLogId: demo.workoutIds[0] })).json();
    const privateChat = await (await api(page, "POST", "/conversations", { relationshipId: demo.relationshipId })).json();
    for (const conversation of [feedback, privateChat]) {
      expect((await api(page, "POST", `/conversations/${conversation.id}/messages`, { clientMessageId: randomUUID(), body: "虚构主线：核对执行与遗漏" })).status()).toBe(201);
      const received = await (await api(learner, "GET", `/conversations/${conversation.id}/messages`)).json();
      expect(received.items[0].body).toBe("虚构主线：核对执行与遗漏");
    }
    await page.getByText("AI 阶段复盘", { exact: true }).click();
    await page.getByRole("button", { name: "预览复盘输入", exact: true }).click();
    await expect(page.getByRole("region", { name: "本次复盘依据" })).toContainText("有效训练样本 3 天");
    await page.getByLabel("复盘生成方式").selectOption("sample");
    await page.getByLabel("复盘资料授权").selectOption("fictional");
    await page.getByLabel("已核对复盘输入及授权范围").check();
    await page.getByRole("button", { name: "生成阶段复盘", exact: true }).click();
    await expect(page.getByRole("region", { name: "阶段复盘结果" })).toContainText("演示样例，非真实模型");
    await page.getByLabel("已核对依据、缺失项与调整建议，仅新建待审草稿").check();
    await page.getByRole("button", { name: "转为训练草稿", exact: true }).click();
    await expect(page).toHaveURL(/\/coach\/drafts\//);
    const draftId = new URL(page.url()).pathname.split("/").at(-1)!;
    const draft = await (await api(page, "GET", `/drafts/${draftId}`)).json();
    expect(draft.publishedVersionId).toBeNull();
    expect(draft.origin.mode).toBe("sample");
    const changed = await api(page, "PUT", `/drafts/${draftId}`, {
      kind: "training", name: "经教练审核的虚构次日调整", relationshipId: demo.relationshipId,
      revision: draft.revision, startsOn: tomorrow, endsOn: tomorrow,
      content: { sessions: [{ day: tomorrow, title: "次日独立调整", exercises: [{ exerciseVersionId: demo.exercise.versionId, sets: [{ kg: 25, reps: 10 }] }] }] },
    });
    expect(changed.status()).toBe(200);
    const before = await (await api(learner, "GET", `/students/${demo.studentId}/calendar?from=${current}&to=${tomorrow}`)).json() as components["schemas"]["CalendarView"];
    expect(before.items.filter(item => item.kind === "nutrition").map(item => item.day).sort()).toEqual([current, tomorrow]);
    await page.goto(`/coach/drafts/${draftId}?replaceVersionId=${demo.trainingVersionId}`);
    await page.getByRole("button", { name: "预览交付", exact: true }).click();
    await expect(page.getByRole("region", { name: "交付预览" })).toContainText("截断原版本「演示训练计划」");
    await page.screenshot({ path: info.outputPath("acceptance-adjustment-1440.png"), fullPage: true });
    await noOverflow(page);
    await page.getByRole("button", { name: "确认交付给学员", exact: true }).click();
    await expect(page.getByRole("link", { name: "查看已交付版本", exact: true })).toBeVisible();
    const after = await (await api(learner, "GET", `/students/${demo.studentId}/calendar?from=${current}&to=${tomorrow}`)).json() as components["schemas"]["CalendarView"];
    expect(after.items.filter(item => item.kind === "nutrition")).toEqual(before.items.filter(item => item.kind === "nutrition"));
    expect(after.items.find(item => item.kind === "training" && item.day === tomorrow)?.versionId).not.toBe(demo.trainingVersionId);
    expect(after.items.find(item => item.kind === "training" && item.day === current)?.versionId).toBe(demo.trainingVersionId);
    const originalRecord = await (await api(learner, "GET", `/workouts/${demo.workoutIds[0]}`)).json() as components["schemas"]["WorkoutRecordView"];
    expect(originalRecord.summary.volumeKg).toBe(760);
    const invitation = await (await api(coachB, "POST", "/invitations", { expiresAt: new Date(Date.now() + 86400000).toISOString() })).json();
    await learner.goto(`/invite#code=${invitation.code}`);
    await expect(learner.getByText(/现任教练：演示教练甲/)).toBeVisible();
    await learner.getByRole("button", { name: "确认接受邀请" }).click();
    await expect(learner.getByText("已加入指导关系。", { exact: true })).toBeVisible();
    const relation = await (await api(learner, "GET", "/relationships")).json();
    const active = relation.items.find((item: { endedAt: string | null }) => !item.endedAt);
    expect(active.coachId).toBe(demo.actors.coachB.id);
    await page.goto(progressPath);
    await expect(page.getByText("内容不存在或已无权访问。", { exact: true })).toBeVisible();
    for (const actor of [page, admin, outsider]) {
      const denied = await api(actor, "GET", `/students/${demo.studentId}/profile`);
      expect([403, 404]).toContain(denied.status());
      expect(await denied.text()).not.toContain("虚构学员小明");
    }
    expect((await api(coachB, "GET", `/workouts/${demo.workoutIds[0]}`)).status()).toBe(200);
    expect((await api(coachB, "GET", `/plan-versions/${demo.trainingVersionId}`)).status()).toBe(404);
    expect((await api(coachB, "GET", `/conversations/${feedback.id}`)).status()).toBe(404);
    expect((await api(coachB, "GET", `/conversations/${privateChat.id}`)).status()).toBe(404);
    expect((await (await api(page, "GET", `/conversations/${privateChat.id}`)).json()).writable).toBe(false);
    const photoPath = `/photos/${demo.photoId}/content?variant=original`;
    expect((await api(coachB, "GET", photoPath)).status()).toBe(404);
    expect((await api(learner, "PUT", `/photos/${demo.photoId}/grants/${active.id}`, undefined, randomUUID())).status()).toBe(200);
    expect((await api(coachB, "GET", photoPath)).status()).toBe(200);
    expect((await api(learner, "DELETE", `/photos/${demo.photoId}/grants/${active.id}`)).status()).toBe(204);
    expect((await api(coachB, "GET", photoPath)).status()).toBe(404);
    await learner.goto("/student/calendar");
    await expect(learner.getByRole("link", { name: /演示训练计划 ·/ })).toBeVisible();
    await expect(learner.getByText("正在载入安排…", { exact: true })).toHaveCount(0);
    await noOverflow(learner);
    await learner.screenshot({ path: info.outputPath("acceptance-after-switch-390.png"), fullPage: true });
    await coachB.goto(`/coach/students/${demo.studentId}/progress?relationshipId=${active.id}`);
    await expect(coachB.getByRole("region", { name: "历史训练完成情况" })).toContainText("暂无训练安排");
    await noOverflow(coachB);
    await info.attach("rebuildable-demo-evidence", { body: JSON.stringify({ source: "fictional-demo", mode: "explicit sample", studentId: demo.studentId, trainingVersionId: demo.trainingVersionId, nutritionVersionId: demo.nutritionVersionId, oldRelationshipId: demo.relationshipId, currentRelationshipId: active.id }), contentType: "application/json" });
  } finally { await Promise.all(contexts.map(context => context.close())); }
});
