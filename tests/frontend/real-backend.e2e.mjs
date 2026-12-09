import assert from 'node:assert/strict';
import { launchBrowser } from './support/cdp.mjs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8090';
const SESSION_KEY = 'fitnourish.session.v1';

const results = [];
function pass(name) { results.push(name); console.log('PASS ' + name); }

async function open(page) {
  await page.setViewport(1360, 900);
  await page.navigate(BASE + '/');
  await page.waitFor('document.getElementById("login-view") && !document.getElementById("login-view").hidden', 30000);
}

async function login(page, username) {
  await page.fill('#login-username', username);
  await page.fill('#login-password', 'demo1234');
  await page.click('#login-submit');
  await page.waitFor('!document.getElementById("app-shell").hidden', 30000);
}

const TITLES = {
  profile: '我的档案', plans: '训练计划', progress: '进度查看', students: '我的学员',
  records: '执行记录', feedback: '沟通反馈', nutrition: '饮食建议', workout: '训练编排',
  aiWorkout: 'AI 训练草稿', accounts: '账号管理', relationships: '指导关系', demo: '演示数据',
};

async function goto(page, route) {
  await page.eval('location.hash = "#/' + route + '"');
  await page.waitFor('document.getElementById("page-title").innerText === ' + JSON.stringify(TITLES[route]), 30000);
  await page.waitFor('!document.querySelector("#main-view .loading-card")', 30000);
  const errors = await page.eval('document.querySelectorAll("#main-view .error-state").length');
  if (errors) {
    throw new Error(route + ' 出现错误态: ' + await page.text('#main-view'));
  }
}

async function selectValue(page, selector, value) {
  await page.eval('(() => { const el = document.querySelector(' + JSON.stringify(selector) +
    '); el.value = ' + JSON.stringify(value) + '; el.dispatchEvent(new Event("change", { bubbles: true })); })()');
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await open(page);
  await login(page, 't001');
  const nav = await page.text('#side-nav');
  assert.ok(nav.includes('我的档案') && nav.includes('训练计划') && nav.includes('进度查看'));
  assert.ok(!nav.includes('账号管理') && !nav.includes('AI 训练草稿'));
  pass('真实后端登录 + 学员导航');

  await goto(page, 'profile');
  assert.equal(await page.eval('document.querySelector("#profile-form input[name=goal]").value'), '增肌');
  pass('真实后端档案读取');

  await goto(page, 'plans');
  await page.waitFor('document.querySelector("#main-view .list-item")', 30000);
  assert.match(await page.text('#main-view'), /哑铃卧推/);
  pass('真实后端已发布训练计划');

  await goto(page, 'progress');
  await page.waitFor('document.querySelector("#progress-body .stat-value")', 30000);
  assert.match(await page.text('#progress-body'), /67%/);
  pass('真实后端进度聚合');

  await goto(page, 'records');
  await selectValue(page, '#training-record-form select[name="planId"]', 'P-001');
  await page.fill('#training-record-form input[name="completedSets"]', '1');
  await page.fill('#training-record-form textarea[name="feeling"]', '真实联调闭环记录');
  await page.click('#training-record-form button[type="submit"]');
  await page.waitFor('document.querySelector("#record-list").innerText.includes("真实联调闭环记录")', 30000);
  pass('真实后端学员提交训练记录');

  await goto(page, 'feedback');
  await page.eval('(() => { const s = document.querySelector("#ask-form select[name=recordId]"); s.selectedIndex = Math.min(1, s.options.length - 1); s.dispatchEvent(new Event("change", { bubbles: true })); })()');
  await page.fill('#ask-form textarea[name="content"]', '真实联调提问：第三组是否需要补练？');
  await page.click('#ask-form button[type="submit"]');
  await page.waitFor('document.querySelector("#feedback-list").innerText.includes("真实联调提问")', 30000);
  pass('真实后端学员围绕记录提问');

  const oldToken = await page.eval('JSON.parse(sessionStorage.getItem(' + JSON.stringify(SESSION_KEY) + ')).token');
  await page.click('#logout-btn');
  await page.waitFor('!document.getElementById("login-view").hidden', 30000);
  const oldStatus = await page.eval('fetch("/api/student/records", { headers: { Authorization: ' +
    JSON.stringify('Bearer ' + oldToken) + ' } }).then((r) => r.status)');
  assert.equal(oldStatus, 401);
  pass('真实后端退出后旧 token 401');

  await login(page, 'c001');
  await goto(page, 'students');
  assert.match(await page.text('#main-view'), /林小测/);
  pass('真实后端教练负责学员');

  await goto(page, 'aiWorkout');
  await selectValue(page, '#student-select', 'T-001');
  await page.click('#ai-generate');
  await page.waitFor('document.querySelector("#ai-draft .pill-ai")', 30000);
  assert.equal(await page.eval('document.querySelector("#ai-draft [data-action=publish-draft]").disabled'), true);
  await page.click('#ai-draft [data-action="adopt-manual"]');
  await page.waitFor('!document.querySelector("#ai-draft .pill-ai")', 30000);
  assert.equal(await page.eval('document.querySelector("#ai-draft [data-action=publish-draft]").disabled'), false);
  pass('真实后端 AI 模拟草稿不可直接发布，转人工后可发布');

  await goto(page, 'workout');
  await selectValue(page, '#student-select', 'T-001');
  await page.fill('#plan-form input[name="trainingDate"]', '2026-12-09');
  const row = '#plan-form [data-item-row]';
  await selectValue(page, row + ' select[data-field="exerciseId"]', 'ACT-001');
  await page.fill(row + ' input[data-field="sets"]', '4');
  await page.fill(row + ' input[data-field="reps"]', '8');
  await page.fill(row + ' input[data-field="weightKg"]', '10');
  await page.click('#save-plan');
  await page.waitFor('document.querySelector("#draft-panel")', 30000);
  await page.click('#draft-panel [data-action="publish-draft"]');
  await page.waitFor('document.querySelector("#draft-slot").innerText.includes("已发布")', 30000);
  pass('真实后端教练人工编排并发布训练计划');

  await goto(page, 'nutrition');
  await selectValue(page, '#student-select', 'T-001');
  await page.fill('#nutrition-form input[name="goal"]', '真实联调饮食目标');
  await page.fill('#nutrition-form textarea[name="body"]', '真实联调饮食正文：训练日补充蛋白质。');
  await page.fill('#nutrition-form textarea[name="mealExample"]', '鸡胸肉、米饭');
  await page.click('#nutrition-save');
  await page.waitFor('document.querySelector("#advice-panel")', 30000);
  await page.click('#advice-panel [data-action="publish-advice"]');
  await page.waitFor('document.querySelector("#advice-panel").innerText.includes("已发布")', 30000);
  pass('真实后端教练编写并发布饮食建议');

  await goto(page, 'feedback');
  await selectValue(page, '#feedback-student', 'T-001');
  await page.waitFor('document.querySelector("#coach-feedback [data-reply-id]")', 30000);
  await page.eval('(() => { const forms = [...document.querySelectorAll("#coach-feedback [data-reply-id]")]; const form = forms.find((f) => f.closest(".list-item").innerText.includes("真实联调提问")); if (!form) throw new Error("未找到待回复提问"); form.querySelector("input[name=content]").value = "真实联调反馈：注意恢复。"; form.requestSubmit(); })()');
  await page.waitFor('document.querySelector("#coach-feedback").innerText.includes("真实联调反馈")', 30000);
  pass('真实后端教练回复学员提问');

  await page.click('#logout-btn');
  await page.waitFor('!document.getElementById("login-view").hidden', 30000);
  await login(page, 'a001');
  await goto(page, 'accounts');
  assert.match(await page.text('#main-view'), /林小测/);
  await goto(page, 'relationships');
  assert.match(await page.text('#main-view'), /建立指导关系/);
  pass('真实后端管理员账号与关系入口');

  await page.click('#logout-btn');
  await page.waitFor('!document.getElementById("login-view").hidden', 30000);
  await login(page, 't001');
  await goto(page, 'plans');
  await page.waitFor('document.querySelector("#main-view .list-item")', 30000);
  assert.match(await page.text('#main-view'), /2026\/12\/09/);
  await goto(page, 'nutrition');
  await page.waitFor('document.querySelector("#main-view .list-item")', 30000);
  assert.match(await page.text('#main-view'), /真实联调饮食目标/);
  await goto(page, 'feedback');
  await page.waitFor('document.querySelector("#feedback-list").innerText.includes("真实联调反馈")', 30000);
  pass('真实后端发布内容与反馈回到学员端');

  await page.click('#logout-btn');
  await page.waitFor('!document.getElementById("login-view").hidden', 30000);
  await login(page, 'a001');

  const reset = await page.eval('fetch("/api/admin/demo/reset", { method: "POST", headers: { Authorization: "Bearer " + JSON.parse(sessionStorage.getItem(' +
    JSON.stringify(SESSION_KEY) + ')).token } }).then(async (r) => ({ status: r.status, body: await r.text() }))');
  assert.equal(reset.status, 200);
  pass('真实后端演示数据重置');

  await goto(page, 'demo');
  assert.match(await page.text('#main-view'), /重置演示数据/);
  pass('真实后端管理员演示页面');

  console.log('REAL_E2E_PASS ' + results.length);
} catch (error) {
  console.error('REAL_E2E_FAIL');
  console.error(error.stack || error);
  process.exitCode = 1;
} finally {
  browser.close();
}
