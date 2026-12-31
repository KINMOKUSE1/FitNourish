import { test, expect, type Page } from "@playwright/test";
import { rebuildDemo } from "./fixtures/demo.js";

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(user.email);
  await page.getByLabel("密码", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
}
test("从工作台进入学员，再在手机按目标保存一组、续练并核对一餐", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const demo = rebuildDemo();
  await signIn(page, demo.accounts.coachA);
  await page.getByRole("searchbox").fill("小明");
  const learner = page.getByRole("link", { name: /虚构学员小明$/ }).first();
  await expect(learner).toBeVisible();
  await page.getByRole('button',{name:'七日分布'}).click();
  await expect(page.locator('.day-row[aria-pressed="true"]')).toHaveCount(1)
  await page.getByRole("searchbox").fill("没有此人")
  await expect(page.locator('.filters')).toContainText("训练有缺口 · 0")
  await page.getByRole("button",{name:"清空筛选"}).click()
  await page.getByRole("button",{name:"执行对照"}).click()
  await page.getByRole("searchbox").fill("小明");
  await learner.click();
  await expect(page.getByRole("link",{name:"学员名单",exact:true}).first()).toHaveAttribute("aria-current","page");
  await expect(page.getByRole("navigation",{name:"当前学员"})).toBeVisible();
  await expect(page.getByRole("link",{name:"查看或制定计划"})).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(demo.studentId + "/profile"));
  await page
    .getByRole("navigation", { name: "当前学员" })
    .getByRole("link", { name: "进度", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(demo.studentId + "/progress.*" + demo.relationshipId),
  );
  await page.getByRole("link", { name: "回到工作台" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("小明");
  const member = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  try {
    await signIn(member, demo.accounts.student);
    await member.getByRole("button", { name: /开始训练/ }).click();
    const first = member.getByRole("group", { name: "第 1 组", exact: true });
    await expect(first.getByLabel("实际重量（kg）")).toBeEmpty();
    const quick=first.getByRole("button", { name: "按目标完成" })
    await expect(quick).toBeVisible()
    expect((await quick.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await quick.click();
    await expect(first.getByText("已保存：40 kg × 10 次")).toBeVisible();
    await expect(
      member.getByRole("region", { name: "组间休息" }),
    ).toBeVisible();
    const nav = member.getByRole("navigation", { name: "快捷导航" });
    await nav.getByRole("link", { name: "今天" }).click();
    await member.getByRole("link", { name: "继续训练" }).click();
    await expect(first.getByLabel("实际重量（kg）")).toHaveValue("40");
    await nav.getByRole("link", { name: "今天" }).click();
    await member.getByRole("link", { name: /示例午餐/ }).click();
    await member.getByRole("button", { name: "记录本餐" }).click();
    await member.getByRole("button", { name: "按计划填写" }).click();
    await member.getByLabel("实际克数（g）").fill("150");
    await expect(member.getByText(/本次填写合计/)).toContainText("180 kcal");
    await member.getByRole("button", { name: "保存实际饮食" }).click();
    await expect(
      member.getByText("已记录摄入：180 kcal", { exact: true }),
    ).toBeVisible();
    await nav.getByRole("link", { name: "今天" }).click();
    await expect(member.getByRole("link", { name: /示例午餐/ })).toContainText(
      "已记录",
    );
    expect(
      await member.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await nav.getByRole("link", { name: "进度" }).click();
    await member.setViewportSize({ width: 320, height: 760 });
    const days = member.locator(".timeline-scroll button");
    await expect(days).toHaveCount(7);
    await expect(days.last()).toBeInViewport({ ratio: 0.99 });
    await member.getByText('查看趋势图',{exact:true}).click()
    const chart=member.locator('.graph input').first()
    await chart.press('ArrowLeft')
    await days.nth(2).click()
    await expect(chart).toHaveValue("2")
    await expect(days.nth(2)).toHaveAttribute('data-current','true')
    await member.getByText("收起趋势图",{exact:true}).click()
    await member.evaluate(()=>window.scrollTo(0,0))
    await member.getByLabel("统计区间").selectOption("30");
    await expect(days).toHaveCount(30);
    await expect(days.last()).toBeInViewport({ ratio: 0.99 });
  } finally {
    await member.close();
  }
});
