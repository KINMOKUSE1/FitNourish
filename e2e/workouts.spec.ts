import { saveSet, finishWorkout } from "./fixtures/ui.js";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api, today, account } from "./fixtures/records.js";

test("手机计划三组录两组可刷新续练，部分结束760kg，并可无计划自主记录", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const student = await account(page, "student");
  const coachContext = await browser.newContext();
  const adminContext = await browser.newContext();
  try {
    const coach = await coachContext.newPage();
    await account(coach, "coach");
    expect(
      (
        await api(coach, "PUT", "/me/coach-profile", {
          displayName: "逐组教练",
          introduction: "课程验收",
        })
      ).status(),
    ).toBe(200);
    const profile = await api(page, "PATCH", "/me/profile", {
      revision: 0,
      basic: {
        displayName: "逐组学员",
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
        location: "gym",
        activityLevel: "light",
      },
      health: { status: "none" },
    });
    expect(profile.status()).toBe(200);
    const invitation = await (
      await api(coach, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const relationship = await (
      await api(
        page,
        "POST",
        "/invitations/accept",
        { code: invitation.code, expectedRelationshipId: null },
        randomUUID(),
      )
    ).json();
    const admin = await adminContext.newPage();
    const owner = provisionAdministrator();
    expect(
      (
        await api(admin, "POST", "/sessions", {
          email: owner.email,
          password: owner.password,
          remember: false,
        })
      ).status(),
    ).toBe(200);
    const name = `逐组动作-${randomUUID()}`;
    const exercise = await (
      await api(admin, "POST", "/admin/library/exercises", {
        name,
        bodyPart: "腿",
        equipment: "杠铃",
        measureKind: "weighted_reps",
        instructions: "教学虚构动作，按自身能力记录。",
        isDemo: true,
      })
    ).json();
    const draft = await (
      await api(coach, "POST", `/students/${student.id}/drafts`, {
        kind: "training",
        relationshipId: relationship.id,
        name: "手机逐组课",
        startsOn: today(),
        endsOn: today(),
        content: {
          sessions: [
            {
              day: today(),
              title: "三组训练",
              exercises: [
                {
                  exerciseVersionId: exercise.versionId,
                  sets: [
                    { kg: 40, reps: 10, restSeconds: 60 },
                    { kg: 45, reps: 8, restSeconds: 60 },
                    { kg: 45, reps: 8, restSeconds: 60 },
                  ],
                },
              ],
            },
          ],
        },
      })
    ).json();
    const preview = await (
      await api(coach, "POST", `/drafts/${draft.id}/preview`, {
        draftRevision: 1,
        effectiveFrom: today(),
      })
    ).json();
    expect(preview.previewId).toBeTruthy();
    expect(
      (
        await api(
          coach,
          "POST",
          `/drafts/${draft.id}/deliver`,
          { draftRevision: 1, previewId: preview.previewId },
          randomUUID(),
        )
      ).status(),
    ).toBe(201);
    await page.goto("/student/calendar");
    await page.getByRole("button", { name: "准备训练", exact: true }).click();
    await page.getByRole("button", { name: "开始训练", exact: true }).click();
    await expect(page).toHaveURL(/\/student\/workouts\/[a-f0-9-]+/);
    const workoutId = new URL(page.url()).pathname.split("/").at(-1)!;
    const group1 = page.getByRole("group", { name: "第 1 组", exact: true });
    await expect(group1.getByLabel(/实际重量/)).toBeEmpty();
    let failed = false;
    const keys: (string | undefined)[] = [];
    await page.route(
      "**/api/v1/workouts/*/exercises/1/sets/1",
      async (route) => {
        if (route.request().method() === "PUT") {
          keys.push(route.request().headers()["idempotency-key"]);
          if (!failed) {
            failed = true;
            await route.abort("connectionfailed");
            return;
          }
        }
        await route.continue();
      },
    );
    await saveSet(page, 1, "40", "10");
    await expect(page.getByRole("alert")).toContainText("无法连接服务");
    await expect(group1.getByLabel(/实际重量/)).toHaveValue("40");
    await group1
      .getByRole("button", { name: "保存第 1 组", exact: true })
      .click();
    await expect(
      page.getByText("第 1 组已保存", { exact: true }),
    ).toBeVisible();
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    await page.getByRole("button", { name: "跳过", exact: true }).click();
    await saveSet(page, 2, "45", "8");
    await expect(
      page.getByText("第 2 组已保存", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(group1.getByLabel(/实际重量/)).toHaveValue("40");
    await expect(
      page
        .getByRole("group", { name: "第 3 组", exact: true })
        .getByLabel(/实际重量/),
    ).toBeEmpty();
    await finishWorkout(page, true);
    const actual = await (
      await api(page, "GET", `/workouts/${workoutId}`)
    ).json();
    expect(actual.status).toBe("partial");
    expect(actual.summary.volumeKg).toBe(760);
    await page.screenshot({
      path: info.outputPath("student-partial-workout-390.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await api(page, "POST", `/relationships/${relationship.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await page.goto("/student/workouts/new");
    await page.getByRole("button", { name: "选择第一个动作" }).click();
    await page.getByLabel("搜索动作", { exact: true }).fill(name);
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await page.getByRole("button", { name: /完成选择/ }).click();
    await page.getByLabel(name + "组数", { exact: true }).fill("1");
    await page.getByRole("button", { name: "开始记录", exact: true }).click();
    await expect(page.getByText(/上次 ·/)).toBeVisible();
    await saveSet(page, 1, "35", "12");
    await expect(
      page.getByText("第 1 组已保存", { exact: true }),
    ).toBeVisible();
    const ownId = new URL(page.url()).pathname.split("/").at(-1)!;
    await finishWorkout(page);
    const own = await (await api(page, "GET", `/workouts/${ownId}`)).json();
    expect(own.status).toBe("completed");
    expect(own.summary.volumeKg).toBe(420);
  } finally {
    await coachContext.close();
    await adminContext.close();
  }
});
