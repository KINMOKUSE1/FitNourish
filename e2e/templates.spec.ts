import { test, expect } from "@playwright/test";
import { scenario, draft, after } from "./fixtures/scenario.js";
import { api } from "./fixtures/records.js";
test("私人模板可创建编辑、复用为独立训练，编辑弹窗不带动页面滚动", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const learnerContext = await browser.newContext(),
    adminContext = await browser.newContext();
  try {
    const data = await scenario(
      page,
      await learnerContext.newPage(),
      await adminContext.newPage(),
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/coach/templates");
    await page.getByRole("button", { name: "新建模板", exact: true }).click();
    await page.getByLabel("模板名称", { exact: true }).fill("三组深蹲模板");
    await page.getByLabel("搜索动作", { exact: true }).fill(data.exercise.name);
    await page
      .getByRole("button", { name: new RegExp(data.exercise.name) })
      .click();
    await page.getByLabel("第1组重量", { exact: true }).fill("20");
    await page.getByLabel("第1组次数", { exact: true }).fill("10");
    await page.getByRole("button", { name: "保存模板", exact: true }).click();
    await expect(
      page.getByText("模板已保存。", { exact: true }),
    ).toBeAttached();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "编辑模板：三组深蹲模板", exact: true })
      .click();
    await expect(page.getByLabel("第1组重量", { exact: true })).toHaveValue(
      "20",
    );
    await page.getByLabel("模板名称", { exact: true }).fill("下肢模板");
    await page.getByRole("button", { name: "保存模板", exact: true }).click();
    await expect(
      page.getByText("模板已保存。", { exact: true }),
    ).toBeAttached();
    await page.keyboard.press("Escape");
    const template = (
      await (await api(page, "GET", "/workout-templates")).json()
    ).items.find((t: { name: string }) => t.name === "下肢模板");
    expect(template.revision).toBe(2);
    const value = await draft(page, data, "training", [after(1)], true);
    await page.goto(`/coach/drafts/${value.id}`);
    await page
      .getByRole("button", { name: "使用私人模板", exact: true })
      .click();
    await page
      .getByLabel("选择私人模板", { exact: true })
      .selectOption(template.id);
    await page.getByLabel("模板训练日期", { exact: true }).fill(after(1));
    await page
      .getByRole("button", { name: "复制模板到此日期", exact: true })
      .click();
    await page.getByRole("button", { name: "保存草稿", exact: true }).click();
    await expect(page.getByText(/草稿已保存/)).toBeVisible();
    const saved = await (await api(page, "GET", `/drafts/${value.id}`)).json();
    expect(saved.content.sessions).toHaveLength(1);
    expect(saved.content.sessions[0].exercises[0].sets[0].kg).toBe(20);
    expect(
      (
        await (
          await api(page, "GET", `/workout-templates/${template.id}`)
        ).json()
      ).revision,
    ).toBe(2);
  } finally {
    await learnerContext.close();
    await adminContext.close();
  }
});
