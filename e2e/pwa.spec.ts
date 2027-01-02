import { logout } from "./fixtures/ui.js";
import { test, expect } from "@playwright/test";
import { account } from "./fixtures/records.js";

test("基础PWA清单和图标可读取，退出后私人页面不可恢复且没有持久私人缓存", async ({
  page,
}) => {
  await page.goto("/login");
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveAttribute("href", "/manifest.webmanifest", {
    timeout: 3000,
  });
  const response = await page.request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("json");
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: "/",
    name: "FitNourish",
    start_url: "/",
    scope: "/",
    display: "standalone",
  });
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(
      (entry: { sizes: string }) => entry.sizes === `${size}x${size}`,
    );
    expect(icon).toBeTruthy();
    const dimensions = await page.evaluate(async (source: string) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, icon.src);
    expect(dimensions).toEqual([size, size]);
  }
  await account(page, "student");
  await page.goto("/student");
  await expect(page).toHaveURL(/\/(student|coach|admin)(?:[/?]|$)/);
  const privateResponses: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/v1/"))
      privateResponses.push(response.headers()["cache-control"] ?? "");
  });
  await page.reload();
  await logout(page);
  await expect(page).toHaveURL(/\/login/);
  expect(privateResponses.length).toBeGreaterThan(0);
  expect(privateResponses.every((value) => value.includes("no-store"))).toBe(
    true,
  );
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/login/);
});
