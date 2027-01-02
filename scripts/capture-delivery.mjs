import { createRequire } from "node:module";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../e2e/package.json", import.meta.url));
const { chromium, expect } = require("@playwright/test");
const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
}
const base = option("--base-url", "http://127.0.0.78:5178");
const credentials = JSON.parse(await readFile(resolve(root, option("--credentials", ".local/demo.json")), "utf8"));
const output = resolve(root, option("--output", "docs/delivery/assets"));
let examples = {};
try { examples = JSON.parse(await readFile(resolve(root, ".local/delivery-capture-context.json"), "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || "chrome", headless: true });
const captures = [];
try {
  for (const role of ["coachA", "student"]) {
    const mobile = role === "student";
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base + "/login");
    await page.getByLabel("邮箱", { exact: true }).fill(credentials.accounts[role].email);
    await page.getByLabel("密码", { exact: true }).fill(credentials.accounts[role].password);
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.waitForURL(mobile ? "**/student" : "**/coach");
    const studentBase = `/coach/students/${credentials.studentId}`;
    const relationship = `relationshipId=${credentials.relationshipId}`;
    const routes = mobile ? [
      ["student-today", "/student"], ["student-progress", "/student/progress"],
      ["student-messages", "/student/messages"], ["student-nutrition", "/student/nutrition"],
      ["student-body", "/student/body"], ["student-photos", "/student/photos"],
      ...(credentials.workoutIds?.length ? [["student-workout", `/student/workouts/${credentials.workoutIds[0]}`]] : []),
    ] : [
      ["coach-dashboard", "/coach"], ["coach-students", "/coach/students"],
      ["coach-messages", "/coach/messages"], ["coach-plan-calendar", `${studentBase}/plans?${relationship}`],
      ["coach-exercise-library", "/coach/library/exercises"],
      ...(examples.ai ? [
        ["coach-plan-editor", `/coach/drafts/${examples.ai.draftId}`],
        ["coach-ai-setup", `/coach/drafts/${examples.ai.draftId}`],
        ["coach-ai-result", `/coach/drafts/${examples.ai.draftId}?aiReviewId=${examples.ai.reviewId}`],
      ] : []),
      ...(examples.stage ? [["coach-ai-stage", `/coach/students/${examples.stage.studentId}/progress?relationshipId=${examples.stage.relationshipId}&stageReviewId=${examples.stage.reviewId}`]] : []),
    ];
    for (const [name, route] of routes) {
      await page.goto(base + route);
      const app = page.locator(mobile ? ".student-app" : ".desk").first();
      await expect(app).toBeVisible();
      await expect(app).toHaveCSS("--primary", "#bb3d21");
      await expect(page.getByText("Unexpected Application Error!", { exact: true })).toHaveCount(0);
      if (name === "coach-dashboard") {
        await expect(page.locator(".execution-overview-heading h2")).toContainText(/本组[1-9]/);
        await expect(page.locator(".execution-overview-heading [role=status]")).not.toContainText("已载入", { timeout: 45000 });
        await expect(page.getByText("读取中…", { exact: true })).toHaveCount(0);
      }
      if (name === "coach-ai-setup") {
        await page.getByRole("button", { name: "AI 辅助", exact: true }).click();
        await page.getByLabel("你想怎样安排？").fill("每周安排三次全身训练，结合深蹲、推和拉，每次约45分钟，循序增加训练量。");
      }
      if (name === "coach-ai-result") await expect(page.getByRole("heading", { name: /^(生成的计划|已采纳的计划)$/ })).toBeVisible();
      if (name === "coach-ai-stage") await expect(page.getByRole("heading", { name: "本阶段结论", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      const dimensions = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, documentWidth: document.documentElement.scrollWidth }));
      if (dimensions.documentWidth > dimensions.width) throw new Error(name + ": horizontal overflow");
      const region = name === "coach-ai-result" || name === "coach-ai-setup"
        ? page.getByRole("dialog", { name: "AI 辅助起草" })
        : name === "coach-ai-stage" ? page.getByRole("dialog", { name: "AI 阶段复盘" }) : null;
      if (region) await region.locator("h2").first().click();
      if (region) await region.screenshot({ path: resolve(output, name + ".png") });
      else await page.screenshot({ path: resolve(output, name + ".png"), fullPage: false });
      captures.push({ image: name + ".png", route, viewport: dimensions, primary: "#bb3d21" });
      console.log("Captured " + name);
    }
    await context.close();
  }
  await writeFile(resolve(output, "screenshots.json"), JSON.stringify({ capturedAt: new Date().toISOString(), source: "Current running application; fictional demonstration data", captures }, null, 2) + "\n");
} finally { await browser.close(); }
