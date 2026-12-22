import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { api, today, account } from "./fixtures/records.js";
import { provisionAdministrator } from "./fixtures/admin.js";

test("教练分别预览两类AI样例、拒绝与采纳，未保存人工编辑保护且不直接交付", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await account(page, "coach");
  expect(
    (
      await api(page, "PUT", "/me/coach-profile", {
        displayName: "AI演示教练",
        introduction: "仅虚构资料",
      })
    ).status(),
  ).toBe(200);
  const studentContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const adminContext = await browser.newContext();
  try {
    const learner = await studentContext.newPage();
    const student = await account(learner, "student");
    expect(
      (
        await api(learner, "PATCH", "/me/profile", {
          revision: 0,
          basic: {
            displayName: "不应发送的姓名",
            birthDate: "2000-01-01",
            sex: "male",
            heightCm: 175,
            weightKg: 80,
          },
          goal: { primaryGoal: "提升体能" },
          training: {
            experience: "beginner",
            daysPerWeek: 3,
            sessionMinutes: 45,
            location: "家中",
            activityLevel: "light",
            equipment: "哑铃",
          },
          diet: { dietType: "普通饮食", mealsPerDay: 3, allergies: "none" },
          health: { status: "none" },
        })
      ).status(),
    ).toBe(200);
    const invite = await (
      await api(page, "POST", "/invitations", {
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
    ).json();
    const relation = await (
      await api(
        learner,
        "POST",
        "/invitations/accept",
        { code: invite.code, expectedRelationshipId: null },
        randomUUID(),
      )
    ).json();
    const admin = await adminContext.newPage();
    const credentials = provisionAdministrator();
    expect(
      (
        await api(admin, "POST", "/sessions", {
          ...credentials,
          remember: false,
        })
      ).status(),
    ).toBe(200);
    const resources = [
      await (
        await api(admin, "POST", "/admin/library/exercises", {
          name: `AI样例动作-${randomUUID()}`,
          bodyPart: "全身",
          equipment: "哑铃",
          measureKind: "weighted_reps",
          instructions: "虚构教学动作",
          isDemo: true,
        })
      ).json(),
      await (
        await api(admin, "POST", "/admin/library/foods", {
          name: `AI样例食物-${randomUUID()}`,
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
      ).json(),
    ];
    let lastReview = "";
    for (const [index, kind] of ["training", "nutrition"].entries()) {
      const name = kind === "training" ? "AI训练走查" : "AI营养走查";
      const draft = await (
        await api(
          page,
          "POST",
          `/students/${student.id}/drafts`,
          {
            kind,
            relationshipId: relation.id,
            name,
            startsOn: today(),
            endsOn: today(),
            content: kind === "training" ? { sessions: [] } : { days: [] },
          },
          randomUUID(),
        )
      ).json();
      await page.goto(`/coach/drafts/${draft.id}`);
      await expect(
        page.getByText("AI 辅助起草与修改", { exact: true }),
      ).toBeVisible({ timeout: 5000 });
      await page.getByText("AI 辅助起草与修改", { exact: true }).click();
      await page.getByLabel("生成方式").selectOption("sample");
      await page.getByLabel("AI 可用资源搜索").fill(resources[index].name);
      await page
        .getByRole("button", { name: "搜索可用资源", exact: true })
        .click();
      await page
        .getByLabel(`允许使用 ${resources[index].name}`, { exact: true })
        .check();
      await page.getByLabel("AI 修改要求").fill("走查预制样例的审核流程");
      for (let attempt = 0; attempt < 2; attempt++) {
        await page
          .getByRole("button", { name: "预览将使用的数据", exact: true })
          .click();
        const input = page.getByRole("region", { name: "AI 输入预览" });
        await expect(input).toBeVisible();
        await expect(input).not.toContainText("不应发送的姓名");
        await expect(input).not.toContainText("2000-01-01");
        await page.getByLabel("本次资料授权").selectOption("fictional");
        await page.getByLabel("我已核对预览内容").check();
        await page
          .getByRole("button", { name: "生成待审建议", exact: true })
          .click();
        await expect(
          page.getByRole("region", { name: "AI 审核结果" }),
        ).toContainText("演示样例，非真实模型");
        expect(
          (await (await api(page, "GET", `/drafts/${draft.id}`)).json())
            .revision,
        ).toBe(1);
        if (attempt === 0) {
          await page.getByLabel("我已审核日期、计量、资源与限制").check();
          await expect(
            page.getByRole("button", { name: "采纳到草稿", exact: true }),
          ).toBeEnabled();
          await page
            .getByLabel("计划名称", { exact: true })
            .fill("未保存人工修改");
          await expect(
            page.getByRole("button", { name: "采纳到草稿", exact: true }),
          ).toBeDisabled();
          await page.getByLabel("计划名称", { exact: true }).fill(name);
          await page
            .getByRole("button", { name: "拒绝建议", exact: true })
            .click();
          await expect(
            page.getByText("已拒绝建议，原草稿保持不变。", { exact: true }),
          ).toBeVisible();
        }
      }
      await page.getByLabel("我已审核日期、计量、资源与限制").check();
      await page
        .getByRole("button", { name: "采纳到草稿", exact: true })
        .click();
      await expect(
        page.getByText("AI 建议已采纳为草稿，尚未交付。", { exact: true }),
      ).toBeVisible();
      const saved = await (
        await api(page, "GET", `/drafts/${draft.id}`)
      ).json();
      expect(saved.revision).toBe(2);
      expect(saved.publishedVersionId).toBeNull();
      lastReview = new URL(page.url()).searchParams.get("aiReviewId")!;
      expect(
        (await api(learner, "GET", `/ai-reviews/${lastReview}`)).status(),
      ).toBe(403);
      await page.screenshot({
        path: info.outputPath(`coach-ai-${kind}-1440.png`),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    const calendar = await (
      await api(
        learner,
        "GET",
        `/students/${student.id}/calendar?from=${today()}&to=${today()}`,
      )
    ).json();
    expect(calendar.items).toEqual([]);
    expect(
      (
        await api(learner, "POST", `/relationships/${relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    expect((await api(page, "GET", `/ai-reviews/${lastReview}`)).status()).toBe(
      404,
    );
  } finally {
    await studentContext.close();
    await adminContext.close();
  }
});
