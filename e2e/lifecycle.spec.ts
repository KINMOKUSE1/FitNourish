import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api, today, account } from "./fixtures/records.js";

test("教练复制版本并从次日仅替换训练，撤回不恢复旧任务且当天实绩保留", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const studentContext = await browser.newContext();
  const adminContext = await browser.newContext();
  try {
    await account(page, "coach");
    await api(page, "PUT", "/me/coach-profile", {
      displayName: "变更教练",
      introduction: "计划版本验收",
    });
    const student = await studentContext.newPage();
    const identity = await account(student, "student");
    const profile = await api(student, "PATCH", "/me/profile", {
      revision: 0,
      basic: {
        displayName: "版本学员",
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
      diet: { dietType: "普通饮食", mealsPerDay: 3, allergies: "none" },
      health: { status: "none" },
    });
    expect(profile.status()).toBe(200);
    const invite = await (
      await api(page, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const relation = await (
      await api(
        student,
        "POST",
        "/invitations/accept",
        { code: invite.code, expectedRelationshipId: null },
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
    const action = await (
      await api(admin, "POST", "/admin/library/exercises", {
        name: `版本动作-${randomUUID()}`,
        measureKind: "weighted_reps",
        bodyPart: "腿部",
        equipment: "杠铃",
        instructions: "虚构教学动作，保持稳定",
        isDemo: true,
      })
    ).json();
    const food = await (
      await api(admin, "POST", "/admin/library/foods", {
        name: `版本食物-${randomUUID()}`,
        category: "谷物",
        state: "cooked",
        unit: "per_100g",
        source: "虚构教学数据",
        energyKcal: 120,
        proteinG: 5,
        fatG: 4,
        carbohydrateG: 16,
        isDemo: true,
      })
    ).json();
    const tomorrow = new Date(today() + "T12:00:00Z");
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const next = tomorrow.toISOString().slice(0, 10);
    const versions: Record<string, any> = {};
    for (const kind of ["training", "nutrition"] as const) {
      const content =
        kind === "training"
          ? {
              sessions: [today(), next].map((day) => ({
                day,
                title: "原训练",
                exercises: [
                  {
                    exerciseVersionId: action.versionId,
                    sets: [{ kg: 40, reps: 10 }],
                  },
                ],
              })),
            }
          : {
              days: [today(), next].map((day) => ({
                day,
                targets: {
                  energyKcal: 300,
                  proteinG: 20,
                  fatG: 10,
                  carbohydrateG: 50,
                },
                meals: [
                  {
                    name: "早餐",
                    items: [{ foodVersionId: food.versionId, grams: 200 }],
                  },
                ],
              })),
            };
      const draft = await (
        await api(page, "POST", `/students/${identity.id}/drafts`, {
          kind,
          relationshipId: relation.id,
          name: kind === "training" ? "原训练版本" : "原营养版本",
          startsOn: today(),
          endsOn: next,
          content,
        })
      ).json();
      const preview = await (
        await api(page, "POST", `/drafts/${draft.id}/preview`, {
          draftRevision: 1,
          effectiveFrom: today(),
        })
      ).json();
      const result = await api(
        page,
        "POST",
        `/drafts/${draft.id}/deliver`,
        { draftRevision: 1, previewId: preview.previewId },
        randomUUID(),
      );
      expect(result.status()).toBe(201);
      versions[kind] = await result.json();
    }
    const log = await (
      await api(
        student,
        "POST",
        "/workouts",
        { slotId: versions.training.workouts[0].id, performedOn: today() },
        randomUUID(),
      )
    ).json();
    await page.goto(`/coach/plan-versions/${versions.training.id}`);
    await page.getByRole("button", { name: "调整计划", exact: true }).click();
    await page.getByLabel("新草稿起始日期").fill(next);
    await page
      .getByRole("button", { name: "复制为新草稿", exact: true })
      .click();
    await expect(page).toHaveURL(/\/coach\/drafts\//);
    await page.getByRole("button", { name: "交付计划", exact: true }).click();
    await expect(
      page.getByRole("radio", { name: "更新已有计划", exact: true }),
    ).toBeChecked();
    await page
      .getByRole("button", { name: "查看交付预览", exact: true })
      .click();
    await expect(page.getByText("安排已预览", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath("coach-replacement-preview-1440.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "确认交付", exact: true }).click();
    await page
      .getByRole("link", { name: "查看已交付版本", exact: true })
      .click();
    await page.getByRole("button", { name: "调整计划", exact: true }).click();
    await page.getByRole("combobox").click();
    await page
      .getByRole("option", { name: "停止未来安排", exact: true })
      .click();
    await page.getByLabel("停止生效日期").fill(next);
    await page
      .getByRole("button", { name: "预览停止后续安排", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "停止安排预览" }),
    ).toContainText("不会恢复");
    await page
      .getByRole("button", { name: "确认停止后续安排", exact: true })
      .click();
    await expect(page.getByText("无生效安排", { exact: true })).toBeVisible();
    const calendar = await (
      await api(
        student,
        "GET",
        `/students/${identity.id}/calendar?from=${today()}&to=${next}`,
      )
    ).json();
    expect(
      calendar.items
        .filter((item: any) => item.kind === "training")
        .map((item: any) => item.day),
    ).toEqual([today()]);
    expect(
      calendar.items
        .filter((item: any) => item.kind === "nutrition")
        .map((item: any) => item.day),
    ).toEqual([today(), next]);
    expect((await api(student, "GET", `/workouts/${log.id}`)).status()).toBe(
      200,
    );
  } finally {
    await studentContext.close();
    await adminContext.close();
  }
});
