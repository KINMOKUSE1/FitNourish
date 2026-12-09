import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './support/server.mjs';
import { launchBrowser } from './support/cdp.mjs';

let harness;
let browser;
const SESSION_KEY = 'fitnourish.session.v1';
const STORAGE = 'sessionStorage';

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

async function login(page, username, password) {
  await page.fill('#login-username', username);
  await page.fill('#login-password', password);
  await page.click('#login-submit');
  await page.waitFor('!document.getElementById("app-shell").hidden', 20000);
}

async function logout(page) {
  await page.click('#logout-btn');
  await page.waitFor('!document.getElementById("login-view").hidden', 20000);
}

async function navText(page) {
  return page.text('#side-nav');
}

test('AC-01-01 三种角色登录后只看到对应入口', async () => {
  const page = await browser.newPage();
  await open(page);

  await login(page, 't001', 'demo1234');
  assert.equal(await page.text('#user-role'), '学员');
  const studentNav = await navText(page);
  for (const label of ['工作台', '我的档案', '训练计划', '饮食建议', '执行记录', '沟通反馈', '进度查看']) {
    assert.ok(studentNav.includes(label), '学员导航应包含 ' + label);
  }
  for (const label of ['我的学员', '训练编排', 'AI 训练草稿', '账号管理', '公共动作', '演示数据']) {
    assert.ok(!studentNav.includes(label), '学员导航不应包含 ' + label);
  }
  assert.equal(await page.eval('location.hash'), '#/overview');

  await logout(page);
  await login(page, 'c001', 'demo1234');
  assert.equal(await page.text('#user-role'), '教练');
  const coachNav = await navText(page);
  for (const label of ['工作台', '我的学员', '训练编排', 'AI 训练草稿', '饮食建议', '执行记录', '沟通反馈', '进度查看']) {
    assert.ok(coachNav.includes(label), '教练导航应包含 ' + label);
  }
  for (const label of ['我的档案', '训练计划', '账号管理', '公共动作', '演示数据']) {
    assert.ok(!coachNav.includes(label), '教练导航不应包含 ' + label);
  }

  await logout(page);
  await login(page, 'a001', 'demo1234');
  assert.equal(await page.text('#user-role'), '管理员');
  const adminNav = await navText(page);
  for (const label of ['工作台', '账号管理', '指导关系', '公共动作', '演示数据']) {
    assert.ok(adminNav.includes(label), '管理员导航应包含 ' + label);
  }
  for (const label of ['我的档案', '训练计划', '训练编排', 'AI 训练草稿', '我的学员', '饮食建议', '执行记录', '沟通反馈', '进度查看']) {
    assert.ok(!adminNav.includes(label), '管理员导航不应包含 ' + label);
  }
});

test('AC-01-02 退出后旧会话失效，401 清除会话并引导登录', async () => {
  const page = await browser.newPage();
  await open(page);
  await login(page, 't001', 'demo1234');

  const oldToken = await page.eval('JSON.parse(sessionStorage.getItem(' + JSON.stringify(SESSION_KEY) + ')).token');
  assert.ok(oldToken);

  await logout(page);
  assert.match(await page.text('#login-notice'), /已退出登录/);
  assert.equal(await page.eval('sessionStorage.getItem(' + JSON.stringify(SESSION_KEY) + ')'), null);

  const oldStatus = await page.eval('fetch("/api/student/records", { headers: { Authorization: ' +
    JSON.stringify('Bearer ' + oldToken) + ' } }).then((r) => r.status)');
  assert.equal(oldStatus, 401, '退出后携带旧 token 直访记录应返回 401');

  await login(page, 't001', 'demo1234');
  const liveToken = await page.eval('JSON.parse(sessionStorage.getItem(' + JSON.stringify(SESSION_KEY) + ')).token');
  assert.ok(liveToken);

  await page.eval('fetch("/__test/force401", { method: "POST" }).then((r) => r.json())');
  await page.click('[data-route="records"]');
  await page.waitFor('!document.getElementById("login-view").hidden && document.getElementById("login-notice").innerText.includes("会话已失效")', 20000);

  assert.match(await page.text('#login-notice'), /会话已失效，请重新登录/);
  assert.equal(await page.eval('sessionStorage.getItem(' + JSON.stringify(SESSION_KEY) + ')'), null);
  assert.equal(await page.eval('location.hash'), '');
  assert.equal(await page.eval('document.getElementById("app-shell").hidden'), true);

  const liveStatus = await page.eval('fetch("/api/student/records", { headers: { Authorization: ' +
    JSON.stringify('Bearer ' + liveToken) + ' } }).then((r) => r.status)');
  assert.equal(liveStatus, 401, '前端收到 401 后不应保留可访问服务端的 token');
});