import { test, expect } from "@playwright/test";
import { scenario, select } from "./fixtures/scenario.js";
import { api } from "./fixtures/records.js";
test("教练生成阶段复盘、恢复结果并转私人草稿，解绑后失效", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60000);
  const studentContext = await browser.newContext(),
    adminContext = await browser.newContext();
  try {
    const learner = await studentContext.newPage(),
      data = await scenario(page, learner, await adminContext.newPage());
    await page.setViewportSize({ width: 1440, height: 900 });
    const path = `/coach/students/${data.student.id}/progress?relationshipId=${data.relation.id}`;
    await page.goto(path);
    await page.getByRole("button", { name: "开始复盘", exact: true }).click();
    await page.getByText("生成设置", { exact: true }).click();
    await select(page, "生成方式", "演示样例");
    await page.getByRole("button", { name: "生成复盘", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "本阶段结论", exact: true }),
    ).toBeVisible();
    const reviewId = new URL(page.url()).searchParams.get("stageReviewId")!;
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "本阶段结论", exact: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "数据依据", exact: true }).click();
    await expect(page.getByText("复盘依据", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "复盘结论", exact: true }).click();
    await page.screenshot({ path: info.outputPath("stage-review.png") });
    await page.getByRole("button", { name: "去编排训练", exact: true }).click();
    await expect(page).toHaveURL(/\/coach\/drafts\//);
    const id = new URL(page.url()).pathname.split("/").at(-1)!;
    expect(
      (await (await api(page, "GET", `/drafts/${id}`)).json())
        .publishedVersionId,
    ).toBeNull();
    expect(
      (
        await api(learner, "POST", `/relationships/${data.relation.id}/end`, {
          confirm: true,
        })
      ).status(),
    ).toBe(204);
    await page.goto(path + `&stageReviewId=${reviewId}`);
    await expect(page.getByRole("alert")).toContainText("已无权访问");
  } finally {
    await studentContext.close();
    await adminContext.close();
  }
});
