import { chooseFood, intake } from "./fixtures/ui.js";
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api, today, account } from "./fixtures/records.js";
function yesterday() {
  const value = new Date(today() + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() - 1);
  return value.toISOString().slice(0, 10);
}

test("手机按餐登记与纠错、加餐、确认及删除，旧食物停用后仍保留原数值", async ({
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
          displayName: "饮食教练",
          introduction: "教学流程",
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await api(page, "PATCH", "/me/profile", {
          revision: 0,
          basic: {
            displayName: "饮食学员",
            birthDate: "2000-01-01",
            sex: "female",
            heightCm: 168,
            weightKg: 80,
          },
          goal: { primaryGoal: "提升体能" },
          training: { activityLevel: "light" },
          diet: { dietType: "普通饮食", mealsPerDay: 3, allergies: "none" },
          health: { status: "none" },
        })
      ).status(),
    ).toBe(200);
    const invitation = await (
      await api(coach, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const relation = await (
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
    const name = `摄入演示食物-${randomUUID()}`;
    const fields = {
      name,
      category: "谷物",
      state: "cooked",
      unit: "per_100g",
      source: "虚构教学数据",
      energyKcal: 120,
      proteinG: 5,
      fatG: 4,
      carbohydrateG: 16,
      isDemo: true,
    };
    const food = await (
      await api(admin, "POST", "/admin/library/foods", fields)
    ).json();
    const draft = await (
      await api(coach, "POST", `/students/${student.id}/drafts`, {
        kind: "nutrition",
        relationshipId: relation.id,
        name: "按餐记录课",
        startsOn: today(),
        endsOn: today(),
        content: {
          days: [
            {
              day: today(),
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
    await page.goto(`/student/nutrition?day=${today()}`);
    await page
      .getByRole("button", { name: "记录早餐", exact: true })
      .first()
      .click();
    await page
      .getByRole("button", { name: "带入推荐食物", exact: true })
      .click();
    await expect(page.getByLabel(/实际克数/)).toHaveValue("200");
    await page.getByLabel(/实际克数/).fill("150");
    let dropped = false;
    const attempts: { id: string; key: string | undefined }[] = [];
    await page.route("**/api/v1/meals/*", async (route) => {
      if (route.request().method() === "PUT") {
        attempts.push({
          id: new URL(route.request().url()).pathname.split("/").at(-1)!,
          key: route.request().headers()["idempotency-key"],
        });
        if (!dropped) {
          dropped = true;
          await route.abort("connectionfailed");
          return;
        }
      }
      await route.continue();
    });
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("无法连接服务");
    await expect(page.getByLabel(/实际克数/)).toHaveValue("150");
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await intake(page, "180");
    expect(attempts[0].id).toBe(attempts[1].id);
    expect(attempts[0].key).toBeTruthy();
    expect(attempts[0].key).toBe(attempts[1].key);
    const actual = await (
      await api(
        page,
        "GET",
        `/students/${student.id}/nutrition-days/${today()}`,
      )
    ).json();
    expect(actual.actual).toEqual({
      energyKcal: 180,
      proteinG: 7.5,
      fatG: 6,
      carbohydrateG: 24,
    });
    await page.getByRole("button", { name: "修改早餐", exact: true }).click();
    await page.getByLabel(/实际克数/).fill("100");
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await intake(page, "120");
    await page
      .getByRole("button", { name: "确认当日已记全", exact: true })
      .click();
    await expect(
      page.getByText("这一天已经记全了", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "记加餐", exact: true }).click();
    await chooseFood(page, name);
    await page.getByLabel(/实际克数/).fill("100");
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await intake(page, "240");
    await page.screenshot({
      path: info.outputPath("student-meal-records-390.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      (
        await api(page, "POST", `/relationships/${relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await page.goto(`/student/nutrition?day=${yesterday()}`);
    await page.getByRole("button", { name: "记录一餐", exact: true }).click();
    await chooseFood(page, name);
    await page.getByLabel(/实际克数/).fill("150");
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await intake(page, "180");
    await page.goto("/student/meals");
    await expect(page.getByRole("link", { name: /180.*kcal/ })).toBeVisible();
    expect(
      (
        await api(admin, "PUT", `/admin/library/foods/${food.id}`, {
          ...fields,
          revision: 1,
          energyKcal: 999,
          enabled: false,
        })
      ).status(),
    ).toBe(200);
    await page.goto(`/student/nutrition?day=${today()}`);
    await page.getByRole("button", { name: "修改早餐", exact: true }).click();
    await page.getByLabel(/实际克数/).fill("150");
    await page.getByRole("button", { name: "保存这餐", exact: true }).click();
    await intake(page, "300");
    const updated = await (
      await api(
        page,
        "GET",
        `/students/${student.id}/nutrition-days/${today()}`,
      )
    ).json();
    const extra = updated.additionalRecords[0];
    await page
      .getByRole("button", { name: extra.name + "更多操作", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "删除误录", exact: true }).click();
    await page.getByRole("button", { name: "删除误录", exact: true }).click();
    await intake(page, "180");
    await page
      .getByRole("button", { name: "早餐更多操作", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "这餐没吃", exact: true }).click();
    await page.getByRole("button", { name: "确认未进食", exact: true }).click();
    await intake(page, "0");
    await page
      .getByRole("button", { name: "早餐更多操作", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "删除误录", exact: true }).click();
    await page.getByRole("button", { name: "删除误录", exact: true }).click();
    const cleared = await (
      await api(
        page,
        "GET",
        `/students/${student.id}/nutrition-days/${today()}`,
      )
    ).json();
    expect(cleared.actual).toBeNull();
  } finally {
    await coachContext.close();
    await adminContext.close();
  }
});
