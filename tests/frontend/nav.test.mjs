import test from 'node:test';
import assert from 'node:assert/strict';
import { navForRole, canAccess, defaultRoute, normalizeRole } from '../../src/main/resources/static/js/nav.js';

const labels = (role) => navForRole(role).map((item) => item.label);

test('AC-01-01 学员导航只包含学员入口', () => {
  assert.equal(normalizeRole('学员'), 'student');
  const items = labels('student');
  assert.deepEqual(items, ['工作台', '我的档案', '训练计划', '饮食建议', '执行记录', '沟通反馈', '进度查看']);
  for (const forbidden of ['我的学员', '训练编排', 'AI 训练草稿', '账号管理', '公共动作', '演示数据']) {
    assert.ok(!items.includes(forbidden), '学员不应出现 ' + forbidden);
  }
  assert.equal(canAccess('student', 'accounts'), false);
  assert.equal(defaultRoute('student'), 'overview');
});

test('AC-01-01 教练导航只包含教练入口', () => {
  assert.equal(normalizeRole('COACH'), 'coach');
  const items = labels('coach');
  assert.deepEqual(items, ['工作台', '我的学员', '训练编排', 'AI 训练草稿', '饮食建议', '执行记录', '沟通反馈', '进度查看']);
  for (const forbidden of ['我的档案', '训练计划', '账号管理', '公共动作', '演示数据']) {
    assert.ok(!items.includes(forbidden), '教练不应出现 ' + forbidden);
  }
  assert.equal(canAccess('coach', 'accounts'), false);
});

test('AC-01-01 管理员导航只包含管理入口', () => {
  assert.equal(normalizeRole('管理员'), 'admin');
  const items = labels('admin');
  assert.deepEqual(items, ['工作台', '账号管理', '指导关系', '公共动作', '演示数据']);
  for (const forbidden of ['我的档案', '训练计划', '训练编排', 'AI 训练草稿', '我的学员', '饮食建议', '执行记录', '沟通反馈', '进度查看']) {
    assert.ok(!items.includes(forbidden), '管理员不应出现 ' + forbidden);
  }
  assert.equal(canAccess('admin', 'workout'), false);
});

test('无法识别的角色不获得任何入口', () => {
  assert.equal(normalizeRole('营养师'), null);
  assert.deepEqual(navForRole('营养师'), []);
  assert.equal(defaultRoute('营养师'), null);
  assert.equal(canAccess('营养师', 'overview'), false);
});
