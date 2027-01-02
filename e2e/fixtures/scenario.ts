import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { api, account, today } from "./records.js";
import { provisionAdministrator } from "./admin.js";
export const after = (days: number) => {
  const d = new Date(today() + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export async function connect(coach: Page, learner: Page) {
  const invite = await (
    await api(coach, "POST", "/invitations", {
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
    })
  ).json();
  const response = await api(
    learner,
    "POST",
    "/invitations/accept",
    { code: invite.code, expectedRelationshipId: null },
    randomUUID(),
  );
  expect(response.status()).toBe(201);
  return response.json();
}
export async function scenario(coach: Page, learner: Page, admin: Page) {
  await account(coach, "coach");
  expect(
    (
      await api(coach, "PUT", "/me/coach-profile", {
        displayName: "回归教练",
        introduction: "训练与营养指导",
      })
    ).status(),
  ).toBe(200);
  const student = await account(learner, "student");
  expect(
    (
      await api(learner, "PATCH", "/me/profile", {
        revision: 0,
        basic: {
          displayName: "回归学员",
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
      })
    ).status(),
  ).toBe(200);
  const relation = await connect(coach, learner);
  const owner = provisionAdministrator();
  expect(
    (
      await api(admin, "POST", "/sessions", { ...owner, remember: false })
    ).status(),
  ).toBe(200);
  const exercise = await (
    await api(admin, "POST", "/admin/library/exercises", {
      name: `回归深蹲-${randomUUID()}`,
      measureKind: "weighted_reps",
      bodyPart: "腿部",
      equipment: "哑铃",
      instructions: "保持稳定并控制回程。",
      isDemo: true,
    })
  ).json();
  const food = await (
    await api(admin, "POST", "/admin/library/foods", {
      name: `回归米饭-${randomUUID()}`,
      category: "谷物",
      state: "cooked",
      unit: "per_100g",
      source: "测试夹具",
      energyKcal: 120,
      proteinG: 5,
      fatG: 4,
      carbohydrateG: 16,
      isDemo: true,
    })
  ).json();
  return { student, relation, exercise, food };
}
export async function draft(
  coach: Page,
  data: Awaited<ReturnType<typeof scenario>>,
  kind: "training" | "nutrition",
  days = [today()],
  empty = false,
) {
  const content =
    kind === "training"
      ? {
          sessions: empty
            ? []
            : days.map((day) => ({
                day,
                title: "全身训练",
                exercises: [
                  {
                    exerciseVersionId: data.exercise.versionId,
                    sets: [
                      { kg: 40, reps: 10, restSeconds: 60 },
                      { kg: 45, reps: 8, restSeconds: 60 },
                    ],
                  },
                ],
              })),
        }
      : {
          days: empty
            ? []
            : days.map((day) => ({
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
                    items: [{ foodVersionId: data.food.versionId, grams: 200 }],
                  },
                ],
              })),
        };
  const response = await api(
    coach,
    "POST",
    `/students/${data.student.id}/drafts`,
    {
      kind,
      relationshipId: data.relation.id,
      name: kind === "training" ? "回归训练计划" : "回归营养计划",
      startsOn: days[0],
      endsOn: days.at(-1),
      content,
    },
  );
  expect(response.status()).toBe(201);
  return response.json();
}
export async function deliver(
  coach: Page,
  value: { id: string; revision: number; startsOn: string },
) {
  const preview = await (
    await api(coach, "POST", `/drafts/${value.id}/preview`, {
      draftRevision: value.revision,
      effectiveFrom: value.startsOn,
    })
  ).json();
  expect(preview.previewId).toBeTruthy();
  const response = await api(
    coach,
    "POST",
    `/drafts/${value.id}/deliver`,
    { draftRevision: value.revision, previewId: preview.previewId },
    randomUUID(),
  );
  expect(response.status()).toBe(201);
  return response.json();
}
export async function select(
  page: Page,
  label: string,
  option: string | RegExp,
) {
  await page.getByLabel(label, { exact: true }).click();
  await page
    .getByRole("option", { name: option, exact: typeof option === "string" })
    .click();
}
export async function previewDelivery(page: Page) {
  await page.getByRole("button", { name: "交付计划", exact: true }).click();
  await page.getByRole("button", { name: "查看交付预览", exact: true }).click();
  await expect(page.getByText("安排已预览", { exact: true })).toBeVisible();
}
