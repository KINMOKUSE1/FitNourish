import { expect, type Page } from "@playwright/test";
export async function selectRole(page: Page, role: string) {
  await page.getByLabel("使用身份", { exact: true }).click();
  await page
    .getByRole("option", {
      name: /coach|教练/.test(role)
        ? "教练 · 指导学员"
        : "学员 · 记录训练与饮食",
      exact: true,
    })
    .click();
}
export async function logout(page: Page) {
  if (new URL(page.url()).pathname.startsWith("/coach")) {
    await page.getByRole("button", { name: "账号菜单", exact: true }).click();
  } else if (/\/student/.test(new URL(page.url()).pathname)) {
    await page.goto("/student/account");
  }
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
}

export async function sendMessage(page: Page, text: string) {
  await page.locator('textarea[data-slot="input-group-control"]').fill(text);
  await page.getByRole("button", { name: "发送消息", exact: true }).click();
}
export async function saveSet(
  page: Page,
  number: number,
  kg: string,
  reps: string,
) {
  const row = page.getByRole("group", { name: `第 ${number} 组`, exact: true });
  await row.getByLabel(/实际重量/).fill(kg);
  await row.getByLabel(/实际次数/).fill(reps);
  await row
    .getByRole("button", { name: `保存第 ${number} 组`, exact: true })
    .click();
}
export async function finishWorkout(page: Page, partial = false) {
  await page.getByRole("button", { name: "结束训练", exact: true }).click();
  await page
    .getByRole("button", {
      name: partial ? "保存已做的组并结束" : "保存并结束",
      exact: true,
    })
    .click();
  await expect(page.getByText("本次训练已保存", { exact: true })).toBeVisible();
}
export async function chooseFood(page: Page, name: string) {
  await page.getByRole("button", { name: /^(选择食物|再加一种食物)$/ }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByLabel("搜索食物", { exact: true }).fill(name);
  await dialog.getByRole("button", { name: "搜索", exact: true }).click();
  await dialog.getByRole("button", { name: new RegExp(name) }).click();
}
export async function intake(page: Page, kcal: string) {
  await expect(
    page
      .getByRole("region", { name: "当日摄入", exact: true })
      .getByText(kcal, { exact: true }),
  ).toBeVisible();
}
