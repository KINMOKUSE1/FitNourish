import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../../src/main/resources/static/js/api.js';
import { createSessionStore } from '../../src/main/resources/static/js/session.js';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
}

function response(status, payload) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

test('AC-01-02 收到 401 时清除会话并触发登录引导', async () => {
  const session = createSessionStore(memoryStorage());
  session.save({ token: 'stale-token', role: 'student' });
  let guided = 0;
  const api = createApi({
    session,
    fetchImpl: async () => response(401, { error: '未认证', code: 'AUTH_REQUIRED' }),
    onUnauthorized: (error) => {
      guided += 1;
      assert.equal(error.code, 'AUTH_REQUIRED');
    },
  });

  await assert.rejects(() => api.get('/api/student/records'), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 401);
    return true;
  });
  assert.equal(session.token(), null);
  assert.equal(session.read(), null);
  assert.equal(guided, 1);
});

test('登录接口自身 401 不清空既有表单流程之外的全局引导', async () => {
  const session = createSessionStore(memoryStorage());
  let guided = 0;
  const api = createApi({
    session,
    fetchImpl: async () => response(401, { error: '账号或密码错误', code: 'AUTH_REQUIRED' }),
    onUnauthorized: () => { guided += 1; },
  });
  await assert.rejects(() => api.post('/api/auth/login', { username: 'x', password: 'bad' }, { skipUnauthorized: true }));
  assert.equal(guided, 0);
});

test('非 2xx 响应保留服务端错误码且不伪造成功', async () => {
  const session = createSessionStore(memoryStorage());
  session.save({ token: 'token', role: 'coach' });
  const api = createApi({
    session,
    fetchImpl: async () => response(504, { error: 'AI 服务不可用', code: 'AI_UNAVAILABLE' }),
  });
  await assert.rejects(() => api.post('/api/coach/students/T-001/plans/ai-draft', {}), (error) => {
    assert.equal(error.status, 504);
    assert.equal(error.code, 'AI_UNAVAILABLE');
    assert.match(error.message, /AI 服务不可用/);
    return true;
  });
});

test('成功响应返回解析后的 JSON 并携带 Bearer 头', async () => {
  const session = createSessionStore(memoryStorage());
  session.save({ token: 'good-token', role: 'student' });
  let captured;
  const api = createApi({
    session,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return response(200, { plans: [] });
    },
  });
  const payload = await api.get('/api/student/plans');
  assert.deepEqual(payload, { plans: [] });
  assert.equal(captured.options.headers.Authorization, 'Bearer good-token');
});
