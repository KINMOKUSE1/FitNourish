import { test, expect } from "@playwright/test";
import { account } from "./fixtures/records.js";
test("账号设置在当前工作区弹出，资料保存后保持原页面", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await account(page, "coach");
  await page.goto("/coach/students");
  await expect(page.getByRole("heading", { name: "学员名单" })).toBeVisible();
  const route = page.url();
  await page.getByRole("button", { name: "账号菜单" }).click();
  await page
    .getByRole("menu")
    .evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
    );
  await page.screenshot({ path: info.outputPath("account-menu.png") });
  await page.getByRole("menuitem", { name: "教练公开资料" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("公开姓名", { exact: true })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "重新核对头像" }),
  ).toHaveCount(0);
  expect(
    await dialog.evaluate((el) => {
      const b = Array.from(el.querySelectorAll("button")).find(
          (x) => x.textContent === "保存公开资料",
        ),
        t = el.querySelector("textarea");
      return (
        !!b &&
        !!t &&
        Math.abs(
          b.getBoundingClientRect().right - t.getBoundingClientRect().right,
        ) < 2
      );
    }),
  ).toBeTruthy();
  await dialog.getByLabel("公开姓名", { exact: true }).fill("林教练");
  await dialog
    .getByLabel("教练介绍", { exact: true })
    .fill("力量训练与饮食指导");
  await dialog
    .getByRole("button", { name: "保存公开资料", exact: true })
    .click();
  await expect(dialog.getByRole("status")).toContainText("公开资料已保存");
  await page.screenshot({ path: info.outputPath("account-profile.png") });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(route);
  await expect(page.getByRole("heading", { name: "学员名单" })).toBeVisible();
  await page.getByRole("button", { name: "账号菜单" }).click();
  await page.getByRole("menuitem", { name: "修改密码" }).click();
  await expect(dialog.getByLabel("当前密码", { exact: true })).toBeVisible();
  await expect(dialog.locator(".brand-symbol")).toBeVisible();
  await dialog.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );
  await page.screenshot({ path: info.outputPath("account-password.png") });
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(route);
  await page.getByRole("button", { name: "账号菜单" }).click();
  await page.getByRole("menuitem", { name: "教练公开资料" }).click();
  await expect(dialog.getByLabel("公开姓名", { exact: true })).toHaveValue(
    "林教练",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "账号菜单" }).click();
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});
