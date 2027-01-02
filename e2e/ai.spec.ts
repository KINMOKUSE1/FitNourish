import { test, expect } from "@playwright/test";
import { scenario, draft, select, after } from "./fixtures/scenario.js";
import { api } from "./fixtures/records.js";
test("教练分别生成两类AI样例并采纳为草稿，人工修改保留且不直接交付", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(90000);
  const context = await browser.newContext();
  try {
    const learner = await context.newPage(),
      admin = await browser.newContext();
    try {
      const data = await scenario(page, learner, await admin.newPage());
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const kind of ["training", "nutrition"] as const) {
        const value = await draft(page, data, kind, [after(1)], true);
        await page.goto(`/coach/drafts/${value.id}`);
        await page
          .getByRole("button", { name: "AI 辅助", exact: true })
          .click();
        await page.getByText("更多设置", { exact: true }).click();
        await select(page, "生成方式", "演示样例");
        await page
          .getByLabel("你想怎样安排？")
          .fill("安排一次适合初学者的计划");
        await page
          .getByRole("button", { name: "生成计划", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "生成的计划" }),
        ).toBeVisible();
        const review = new URL(page.url()).searchParams.get("aiReviewId")!;
        const before = await (
          await api(page, "GET", `/drafts/${value.id}`)
        ).json();
        expect(before.revision).toBe(value.revision);
        expect(before.publishedVersionId).toBeNull();
        await page
          .getByRole("button", { name: "采纳到草稿", exact: true })
          .click();
        await expect(
          page.getByRole("button", { name: "已采纳", exact: true }),
        ).toBeDisabled();
        const accepted = await (
          await api(page, "GET", `/ai-reviews/${review}`)
        ).json();
        expect(accepted.state).toBe("accepted");
        const current = await (
          await api(page, "GET", `/drafts/${value.id}`)
        ).json();
        expect(current.revision).toBeGreaterThan(value.revision);
        expect(current.publishedVersionId).toBeNull();
        await page.screenshot({ path: info.outputPath(`ai-${kind}.png`) });
        await page.keyboard.press("Escape");
        await page
          .getByRole("button", { name: "计划设置", exact: true })
          .click();
        await page
          .getByLabel("计划名称", { exact: true })
          .fill("手动调整的计划");
        await page
          .getByRole("button", { name: "应用更改", exact: true })
          .click();
        await page
          .getByRole("button", { name: "AI 辅助", exact: true })
          .click();
        await expect(
          page.getByText("先保存编辑区的更改", { exact: true }),
        ).toBeVisible();
        expect(
          (await (await api(page, "GET", `/drafts/${value.id}`)).json()).name,
        ).not.toBe("手动调整的计划");
      }
    } finally {
      await admin.close();
    }
  } finally {
    await context.close();
  }
});
