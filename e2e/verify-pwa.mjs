import { chromium } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const base = process.env.PWA_BASE_URL ?? "https://localhost";
const evidence = process.env.PWA_EVIDENCE_DIR ?? "/evidence";
await mkdir(evidence, { recursive: true });
const context = await chromium.launchPersistentContext("/tmp/fitnourish-pwa-profile", {
  channel: "chrome", headless: false, viewport: { width: 1440, height: 900 },
  ignoreHTTPSErrors: false,
});
context.setDefaultTimeout(20_000);
console.log("Chrome started");
const browser = context.browser();
const cdp = await browser.newBrowserCDPSession();
const report = { environment: "Debian container, real headed Chrome under Xvfb", browser: browser.version(), base, ignoresCertificateErrors: false };
let installed = false;
try {
  const page = context.pages()[0] ?? await context.newPage();
  const response = await page.goto(base + "/login");
  assert(response.ok());
  report.tls = await response.securityDetails();
  report.secureContext = await page.evaluate(() => isSecureContext);
  assert(report.secureContext && report.tls?.protocol.startsWith("TLS"));
  const pageCdp = await context.newCDPSession(page);
  report.manifest = await pageCdp.send("Page.getAppManifest");
  assert.equal(report.manifest.errors.length, 0);
  const manifest = JSON.parse(report.manifest.data);
  assert.equal(manifest.id, "/");
  assert.equal(manifest.display, "standalone");
  report.installability = await pageCdp.send("Page.getInstallabilityErrors");
  assert.equal(report.installability.installabilityErrors.length, 0);
  const manifestId = base + "/";
  await cdp.send("PWA.install", { manifestId, installUrlOrBundleUrl: base + "/" });
  installed = true;
  await cdp.send("PWA.changeAppUserSettings", { manifestId, displayMode: "standalone" });
  report.osAppState = await cdp.send("PWA.getOsAppState", { manifestId });
  const opened = context.waitForEvent("page", { timeout: 20_000 });
  report.launch = await cdp.send("PWA.launch", { manifestId });
  const appPage = await opened;
  await appPage.waitForLoadState("domcontentloaded");
  await appPage.waitForURL(base + "/login");
  report.standalone = await appPage.evaluate(() => matchMedia("(display-mode: standalone)").matches);
  assert.equal(report.standalone, true);
  const credentials = { email: `pwa-${randomUUID()}@example.com`, password: `PwaDemo65!${randomUUID()}` };
  const registration = await appPage.evaluate(async (credentials) => {
    const headers = { "Content-Type": "application/json", "X-FitNourish-Request": "web" };
    const register = await fetch("/api/v1/accounts", { method: "POST", headers, body: JSON.stringify({ ...credentials, role: "student" }) });
    const login = await fetch("/api/v1/sessions", { method: "POST", headers, body: JSON.stringify({ ...credentials, remember: false }) });
    return { register: register.status, login: login.status };
  }, credentials);
  assert.equal(registration.register, 201);
  assert.equal(registration.login, 200);
  await appPage.goto(base + "/student");
  await appPage.getByRole("button", { name: "打开个人菜单", exact: true }).waitFor();
  const privateRead = await appPage.evaluate(async () => {
    const response = await fetch("/api/v1/me/profile");
    return { status: response.status, cache: response.headers.get("cache-control") };
  });
  assert.equal(privateRead.status, 200);
  assert(privateRead.cache.includes("no-store"));
  await appPage.screenshot({ path: `${evidence}/pwa-installed-1440.png`, fullPage: true });
  await appPage.getByRole("button", { name: "打开个人菜单", exact: true }).click();
  await appPage.getByRole("button", { name: "退出登录", exact: true }).click();
  await appPage.waitForURL(base + "/login");
  report.afterLogout = await appPage.evaluate(async () => ({
    status: (await fetch("/api/v1/me/profile")).status,
    caches: await caches.keys(), localStorageKeys: Object.keys(localStorage),
    sessionStorageKeys: Object.keys(sessionStorage),
  }));
  assert.equal(report.afterLogout.status, 401);
  assert.deepEqual(report.afterLogout.caches, []);
  assert.deepEqual(report.afterLogout.localStorageKeys, []);
  assert.deepEqual(report.afterLogout.sessionStorageKeys, []);
  await appPage.goto(base + "/student");
  await appPage.waitForURL(base + "/login");
  report.result = "passed";
} catch (error) {
  report.result = "failed";
  report.error = String(error);
  throw error;
} finally {
  await writeFile(`${evidence}/pwa.json`, JSON.stringify(report, null, 2) + "\n");
  if (installed) await cdp.send("PWA.uninstall", { manifestId: base + "/" }).catch(() => {});
  await context.close();
}
console.log(JSON.stringify({ result: report.result, browser: report.browser, standalone: report.standalone }));
