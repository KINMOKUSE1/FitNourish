import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './support/server.mjs';
import { launchBrowser } from './support/cdp.mjs';

let harness;
let browser;

before(async () => {
  harness = await startTestServer();
  browser = await launchBrowser();
});

after(async () => {
  browser?.close();
  await harness?.close();
});

async function open(page) {
  await page.setViewport(1280, 900);
  await page.navigate(harness.baseUrl + '/');
  await page.waitFor('document.getElementById("login-view") && !document.getElementById("login-view").hidden');
}

async function login(page, username) {
  await page.fill('#login-username', username);
  await page.fill('#login-password', 'demo1234');
  await page.click('#login-submit');
  await page.waitFor('!document.getElementById("app-shell").hidden', 20000);
}

async function gotoRoute(page, route) {
  await page.eval('location.hash = "#/' + route + '"');
  await page.waitFor('document.getElementById("page-title").innerText.length > 0');
  await page.waitFor('!document.querySelector("#main-view .loading-card")', 20000);
  const errors = await page.eval('document.querySelectorAll("#main-view .error-state").length');
  assert.equal(errors, 0, route + ' 不应显示读取失败');
}

async function selectValue(page, selector, value) {
  await page.eval('(() => { const el = document.querySelector(' + JSON.stringify(selector) +
    '); el.value = ' + JSON.stringify(value) + '; el.dispatchEvent(new Event("change", { bubbles: true })); })()');
}

test('九模块界面在契约样例数据下均可渲染', async () => {
  const page = await browser.newPage();
  await open(page);
  await login(page, 't001');

  await gotoRoute(page, 'profile');
  assert.equal(await page.eval('document.querySelector("#profile-form input[name=goal]").value'), '增肌');
  assert.equal(await page.eval('document.querySelector("#profile-form input[name=equipment]").value'), '哑铃');

  await gotoRoute(page, 'plans');
  assert.match(await page.text('#main-view'), /哑铃卧推/);
  assert.match(await page.text('#main-view'), /已发布/);

  await gotoRoute(page, 'nutrition');
  assert.match(await page.text('#main-view'), /每日蛋白质摄入充足/);

  await gotoRoute(page, 'records');
  assert.match(await page.text('#main-view'), /训练记录/);
  assert.match(await page.text('#main-view'), /鸡胸肉/);

  await gotoRoute(page, 'feedback');
  assert.match(await page.text('#main-view'), /第三组没完成/);
  assert.match(await page.text('#main-view'), /本周不补练/);

  await gotoRoute(page, 'progress');
  assert.match(await page.text('#main-view'), /67%/);
  assert.match(await page.text('#main-view'), /\+1 kg/);
});

test('教练端训练、AI 草稿、饮食、记录、反馈、进度可渲染，AI 模拟不可直接发布', async () => {
  const page = await browser.newPage();
  await open(page);
  await login(page, 'c001');

  await gotoRoute(page, 'students');
  assert.match(await page.text('#main-view'), /林小测/);
  assert.equal(await page.eval('document.querySelector("#coach-profile-form textarea[name=bio]").value'), '专注基础力量');

  await gotoRoute(page, 'workout');
  assert.match(await page.text('#main-view'), /哑铃卧推/);

  await gotoRoute(page, 'aiWorkout');
  assert.match(await page.text('#main-view'), /AI 模拟数据|尚未生成草稿/);
  await selectValue(page, '#student-select', 'T-001');
  await page.click('#ai-generate');
  await page.waitFor('document.querySelector("#ai-draft .pill-ai")', 20000);
  assert.match(await page.text('#ai-draft'), /AI 模拟数据/);
  assert.equal(await page.eval('document.querySelector("#ai-draft [data-action=publish-draft]").disabled'), true);
  await page.click('#ai-draft [data-action="adopt-manual"]');
  await page.waitFor('!document.querySelector("#ai-draft .pill-ai")', 20000);
  assert.equal(await page.eval('document.querySelector("#ai-draft [data-action=publish-draft]").disabled'), false);

  await gotoRoute(page, 'nutrition');
  await selectValue(page, '#student-select', 'T-001');
  await page.waitFor('document.querySelector("#nutrition-history .list-item")', 20000);
  assert.match(await page.text('#nutrition-history'), /每日蛋白质摄入充足/);

  await gotoRoute(page, 'records');
  await selectValue(page, '#records-student', 'T-001');
  await page.waitFor('document.querySelector("#coach-records .list-item")', 20000);
  assert.match(await page.text('#coach-records'), /训练记录/);

  await gotoRoute(page, 'feedback');
  await selectValue(page, '#feedback-student', 'T-001');
  await page.waitFor('document.querySelector("#coach-feedback [data-reply-id]")', 20000);
  assert.match(await page.text('#coach-feedback'), /第三组没完成/);

  await gotoRoute(page, 'progress');
  await selectValue(page, '#progress-student', 'T-001');
  await page.waitFor('document.querySelector("#coach-progress .stat-value")', 20000);
  assert.match(await page.text('#coach-progress'), /67%/);
});

test('管理员账号、关系、动作、演示数据可渲染并建立关系', async () => {
  const page = await browser.newPage();
  await open(page);
  await login(page, 'a001');

  await gotoRoute(page, 'accounts');
  assert.match(await page.text('#main-view'), /林小测/);
  assert.match(await page.text('#main-view'), /王教练/);

  await gotoRoute(page, 'relationships');
  assert.match(await page.text('#main-view'), /建立指导关系/);
  await selectValue(page, '#relationship-form select[name="coachId"]', 'C-001');
  await selectValue(page, '#relationship-form select[name="studentId"]', 'T-002');
  await page.click('#relationship-form button[type="submit"]');
  await page.waitFor('document.querySelector("#relationship-result .kv")', 20000);
  assert.match(await page.text('#relationship-result'), /REL-002/);

  await gotoRoute(page, 'exercises');
  assert.match(await page.text('#main-view'), /哑铃卧推/);
  assert.match(await page.text('#main-view'), /哑铃划船/);

  await gotoRoute(page, 'demo');
  assert.match(await page.text('#main-view'), /重置演示数据/);
});
