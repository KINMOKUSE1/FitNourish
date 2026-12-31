// Standalone smoke test against the dedicated local roster created by seed-roster.mjs.
import { chromium, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const { accounts } = JSON.parse(
  await readFile(new URL("../.local/demo.json", import.meta.url)),
);
const base = "http://127.0.0.78:5178";
const url = base + "/preview/students.html";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const rows = page.locator("tbody tr");
  const search = page.getByRole("textbox", { name: "搜索学员或目标" });
  async function login(account) {
    await page.goto(url);
    await page.getByLabel("邮箱").fill(account.email);
    await page.getByLabel("密码").fill(account.password);
    await button("登录并查看名单").click();
  }
  await login(accounts.coachA);
  await expect(rows).toHaveCount(25, { timeout: 15000 });
  await expect(page.getByText("已选 0 人，共 28 人")).toBeAttached();
  console.log("Login & cursor pagination OK");
  await button("下一页").click();
  await expect(rows).toHaveCount(3);
  await search.fill("林知夏");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("10 公里");
  await search.fill("未填姓名");
  await expect(rows.first()).toContainText("未填姓名");
  await search.fill("虚构学员小明");
  await expect(rows.first()).toContainText("提升体能");
  await button("重置").click();
  await expect(rows).toHaveCount(25);
  console.log("Search, missing name, reset OK");
  for (const name of ["训练资料", "营养资料"]) {
    await button(name).first().click();
    await page.getByRole("option", { name: /待补充/ }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("option")).toHaveCount(0);
    await expect(rows).toHaveCount(name === "训练资料" ? 8 : 3);
  }
  await page.getByRole("checkbox", { name: "全选本页" }).click();
  await expect(page.getByText("已选 3 人，共 3 人")).toBeAttached();
  await button("重置").click();
  await button("视图").click();
  await page.getByRole("menuitemcheckbox", { name: "营养资料" }).click();
  await expect(page.locator("thead th")).toHaveCount(5);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await button("视图").click();
  await page.getByRole("menuitemcheckbox", { name: "营养资料" }).click();
  await expect(page.locator("thead th")).toHaveCount(6);
  await button("训练资料").last().click();
  await page.getByRole("menuitem", { name: "升序" }).click();
  await expect(rows.first().locator("td").nth(3)).toHaveText("待补充");
  console.log("Facets, selection, view, sorting OK");
  await search.fill("林知夏");
  await rows.first().getByRole("button").click();
  await expect(page.getByRole("menuitem")).toHaveCount(4);
  const links = await page
    .getByRole("menuitem")
    .evaluateAll((nodes) => nodes.map((n) => n.href));
  expect(links).toHaveLength(4);
  await page.keyboard.press("Escape");
  links.push(
    await page.getByText("邀请学员", { exact: true }).evaluate((n) => n.href),
  );
  const target = await page.context().newPage();
  for (const link of links) {
    await target.goto(link);
    await target.locator("h1").first().waitFor();
    const title = await target.locator("h1").first().innerText();
    console.log("Destination", title);
    expect(title).toMatch(/档案|计划|进度|进展|备注|邀请|日历/);
    expect(
      await target.evaluate(() =>
        getComputedStyle(document.documentElement)
          .getPropertyValue("--primary")
          .trim(),
      ),
    ).toBe("#23694e");
  }
  await target.close();
  await button("教练菜单").click();
  await page.getByText("退出登录", { exact: true }).click();
  await expect(page.getByText("教练登录", { exact: true })).toBeVisible();
  await login(accounts.student);
  await expect(page.getByText(/仅教练可查看/)).toBeVisible();
  await expect(rows).toHaveCount(0);
  await button("退出登录").click();
  await expect(page.getByText("教练登录", { exact: true })).toBeVisible();
  await login(accounts.coachB);
  await expect(page.getByText("暂无指导中的学员")).toBeVisible();
  await expect(page.getByText("林知夏")).toHaveCount(0);
  expect(errors).toEqual([]);
  console.log("Logout, non-coach access, independent empty roster OK");
} finally {
  await browser.close();
}
