import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { provisionAdministrator } from "./fixtures/admin.js";
import { api, today, account } from "./fixtures/records.js";

test("无教练学员查看分类型实际进度与饮食历史，切换窗口和图表，教练解绑后失权", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  const student = await account(page, "student");
  const adminContext = await browser.newContext();
  const coachContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  try {
    await page.goto("/student/progress");
    await expect(
      page.getByRole("heading", { name: "我的进度", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: /历史计划完整训练比例，无可统计安排/ }),
    ).toBeVisible();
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
    const refs = [];
    for (const measureKind of ["weighted_reps", "bodyweight_reps", "timed"]) {
      const result = await api(admin, "POST", "/admin/library/exercises", {
        name: `进度动作-${randomUUID()}`,
        measureKind,
        bodyPart: "全身",
        equipment: "自选",
        instructions: "虚构教学动作",
        isDemo: true,
      });
      expect(result.status()).toBe(201);
      refs.push(await result.json());
    }
    let record = await (
      await api(
        page,
        "POST",
        "/workouts",
        {
          performedOn: today(),
          exercises: refs.map((ref) => ({
            exerciseVersionId: ref.versionId,
            setCount: 1,
          })),
        },
        randomUUID(),
      )
    ).json();
    const sets = [
      { mode: "weighted", kg: 40, reps: 10 },
      { mode: "bodyweight", reps: 12 },
      { mode: "timed", seconds: 60 },
    ];
    for (let index = 0; index < 3; index++) {
      const response = await api(
        page,
        "PUT",
        `/workouts/${record.id}/exercises/${index + 1}/sets/1`,
        {
          revision: record.revision,
          exerciseVersionId: refs[index].versionId,
          ...sets[index],
        },
        randomUUID(),
      );
      expect(response.status()).toBe(200);
      record = await response.json();
    }
    await page.reload();
    await page.getByRole("button", { name: "近30天", exact: true }).click();
    await expect(page).toHaveURL(/days=30/);
    await expect(
      page.getByRole("img", { name: /每日实际负重容量/ }).locator("svg"),
    ).toBeVisible();
    const report = await (
      await api(page, "GET", `/students/${student.id}/progress?days=30`)
    ).json();
    expect(report.training.today.actual).toMatchObject({
      volumeKg: 400,
      bodyweightReps: 12,
      timedSeconds: 60,
    });
    await page.screenshot({
      path: info.outputPath("student-progress-390.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const food = await (
      await api(admin, "POST", "/admin/library/foods", {
        name: `进度食物-${randomUUID()}`,
        category: "谷物",
        state: "cooked",
        unit: "per_100g",
        source: "虚构教学数据",
        energyKcal: 100,
        proteinG: 10,
        fatG: 10,
        carbohydrateG: 10,
        isDemo: true,
      })
    ).json();
    expect(
      (
        await api(
          page,
          "PUT",
          `/meals/${randomUUID()}`,
          {
            revision: 0,
            mealSlotId: null,
            eatenOn: today(),
            name: "无计划加餐",
            status: "recorded",
            items: [{ foodVersionId: food.versionId, grams: 150 }],
          },
          randomUUID(),
        )
      ).status(),
    ).toBe(200);
    await page.goto("/student/meals");
    await expect(page.getByRole("link", { name: /无计划加餐/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /无计划加餐/ })).toContainText(
      /150\s*kcal/,
    );
    const coach = await coachContext.newPage();
    await account(coach, "coach");
    expect(
      (
        await api(coach, "PUT", "/me/coach-profile", {
          displayName: "进度教练",
          introduction: "只读统计",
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
    await coach.goto(
      `/coach/students/${student.id}/progress?relationshipId=${relation.id}`,
    );
    await expect(
      coach.getByRole("heading", { name: "训练与营养进度", exact: true }),
    ).toBeVisible();
    expect(
      (
        await (
          await api(
            coach,
            "GET",
            `/students/${student.id}/progress?days=7&relationshipId=${relation.id}`,
          )
        ).json()
      ).training.today.actual.volumeKg,
    ).toBe(400);
    await coach.screenshot({
      path: info.outputPath("coach-progress-1440.png"),
      fullPage: true,
    });
    expect(
      await coach.evaluate(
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
    await coach.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(coach.getByRole("alert")).toContainText("无权访问");
    await expect(
      coach.getByRole("img", { name: /每日实际负重容量/ }),
    ).toHaveCount(0);
  } finally {
    await adminContext.close();
    await coachContext.close();
  }
});
