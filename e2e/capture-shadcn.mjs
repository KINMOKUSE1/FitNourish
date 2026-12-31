import { chromium, expect } from "@playwright/test";
import fs from "node:fs";
const base = "http://127.0.0.78:5178",
  account = JSON.parse(
    fs.readFileSync(new URL("../.local/demo.json", import.meta.url), "utf8"),
  ).accounts.coachA;
const url = {
  site: "https://ui.shadcn.com/examples/tasks",
  tasks: base + "/preview/tasks.html",
  students: base + "/preview/students.html",
};
const out = ".local/comparison-" + Date.now() + "/";
fs.mkdirSync(out, { recursive: true });
const offsets = {};
const b = await chromium.launch({ channel: "chrome" });
try {
  console.log(b.version());
  for (const kind of ["tasks", "students", "site"]) {
    const zh = kind === "students";
    const p = await b.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: "light",
      locale: "zh-CN",
    });
    p.setDefaultTimeout(10000);

    p.on("pageerror", (e) => console.error(e.message));
    if (zh) {
      const r = await p.request.post(base + "/api/v1/sessions", {
        data: { ...account, remember: false },
        headers: { Origin: base, "X-FitNourish-Request": "web" },
      });
      if (!r.ok()) throw Error("Login " + r.status());
    }
    await p.goto(url[kind], { waitUntil: "domcontentloaded", timeout: 75000 });
    const h = p.getByText(zh ? "学员名单" : "Welcome back!", { exact: true }),
      input = p
        .locator("input[data-slot=input]")
        .filter({ visible: true })
        .last();
    await h.waitFor({ timeout: 30000 });
    await p.locator("tbody tr td:nth-child(2)").first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    if (kind === "site")
      await p.waitForLoadState("load", { timeout: 90000 }).catch(() => {});
    if (!zh)
      await h.locator("../..").locator("img").waitFor({ timeout: 30000 });
    const frame = h.locator("../../../..");
    const align = () =>
      frame.evaluate(
        (el, site) =>
          window.scrollBy(0, el.getBoundingClientRect().y - (site ? 80 : 24)),
        kind === "site",
      );
    await p.waitForTimeout(700);
    for (const [width, height] of [
      [1440, 900],
      [1366, 768],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width, height });
      await align();
      await p.mouse.move(0, 0);
      await p.evaluate(() => document.activeElement.blur());
      await p.waitForTimeout(450);
      const path = out + kind + "-" + width;
      async function snap(name) {
        await p.waitForTimeout(300);
        await p.evaluate(() => document.fonts.ready);
        await p.screenshot({ path: path + "-" + name + ".png" });
      }
      await snap("normal");
      const metrics = await h.evaluate((h) => {
        const rect = (n) => {
          const { x, y, width, height } = n.getBoundingClientRect();
          return [x, y, width, height];
        };
        return {
          heading: rect(h),
          container: rect(
            h.parentElement.parentElement.parentElement.parentElement,
          ),
          table: rect(document.querySelector("table")),
          cells: [...document.querySelectorAll("tbody tr:first-child td")].map(
            rect,
          ),
          rows: document.querySelectorAll("tbody tr").length,
          overflow: document.documentElement.scrollWidth > innerWidth,
          avatar:
            h.parentElement.parentElement.querySelector("img")?.naturalWidth,
        };
      });
      expect(metrics.rows).toBe(25);
      expect(metrics.overflow).toBe(false);
      console.log(kind, width);
      fs.writeFileSync(path + ".json", JSON.stringify(metrics));
      await p.locator("tbody tr").nth(2).hover();
      await snap("hover");
      await p.mouse.move(0, 0);
      await input.focus();
      await snap("focus");
      await p
        .locator("tbody tr")
        .first()
        .locator("button[aria-haspopup=menu]")
        .click();
      await p.getByRole("menu").waitFor({ timeout: 30000 });
      await snap("menu");
      await p.keyboard.press("Escape");
      await p
        .getByRole("button", { name: zh ? "训练资料" : "Status", exact: true })
        .first()
        .click();
      await p.getByRole("option").first().waitFor();
      await snap("filter");
      await p.keyboard.press("Escape");
      await p.mouse.move(0, 0);
      await input.fill("zzzzzzzz");
      await expect(p.locator("tbody tr")).toHaveCount(1);
      await align();
      await snap("empty");
      if (kind === "site")
        offsets[width] = Math.round((await frame.boundingBox()).y) - 24;
      await input.fill("");
      await input.blur();
      await expect(p.locator("tbody tr")).toHaveCount(25);
      await align();
      await p.locator("tbody tr").first().locator("[role=checkbox]").click();
      await p.mouse.move(0, 0);
      await snap("selected");
      await p.locator("tbody tr").first().locator("[role=checkbox]").click();
      await p.keyboard.press("Escape");
    }
    await p.close();
  }
} finally {
  await b.close();
}
const gallery = fs.readFileSync(
  new URL("./shadcn-comparison.html", import.meta.url),
  "utf8",
);
fs.writeFileSync(
  out + "index.html",
  gallery.replace("EMPTY_OFFSETS", JSON.stringify(offsets)),
);
console.log(out + "index.html");
