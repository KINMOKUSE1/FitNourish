import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const STATIC_ROOT = join(process.cwd(), 'src/main/resources/static');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

const ACCOUNTS = {
  t001: { password: 'demo1234', role: '学员', displayName: '林小测', accountId: 'T-001', token: 'student-token-1' },
  c001: { password: 'demo1234', role: '教练', displayName: '王教练', accountId: 'C-001', token: 'coach-token-1' },
  a001: { password: 'demo1234', role: '管理员', displayName: '管理员甲', accountId: 'A-001', token: 'admin-token-1' },
};

const accountList = [
  { id: 'T-001', username: 't001', role: '学员', displayName: '林小测', enabled: true },
  { id: 'T-002', username: 't002', role: '学员', displayName: '陈小验', enabled: true },
  { id: 'C-001', username: 'c001', role: '教练', displayName: '王教练', enabled: true },
  { id: 'C-002', username: 'c002', role: '教练', displayName: '李教练', enabled: true },
  { id: 'A-001', username: 'a001', role: '管理员', displayName: '管理员甲', enabled: true },
];
const exerciseList = [
  { id: 'ACT-001', name: '哑铃卧推', enabled: true },
  { id: 'ACT-002', name: '哑铃划船', enabled: false },
];
const planItems = [{ exerciseId: 'ACT-001', exerciseName: '哑铃卧推', sets: 3, reps: 10, weightKg: 12 }];
const P001 = {
  id: 'P-001', studentId: 'T-001', coachId: 'C-001', status: 'published', trainingDate: '2026-11-09',
  source: 'manual', version: 1, confirmedBy: 'C-001', confirmedAt: '2026-11-08T20:00:00',
  createdAt: '2026-11-08T19:00:00', items: planItems,
};
const D001 = {
  id: 'D-001', studentId: 'T-001', coachId: 'C-001', status: 'draft', trainingDate: '2026-11-16',
  source: 'ai-stub', realGeneration: false, version: 0, items: planItems,
};
const D002 = { ...D001, id: 'D-002' };
const N002 = {
  id: 'N-002', studentId: 'T-001', coachId: 'C-001', status: 'published', goal: '每日蛋白质摄入充足',
  body: '三餐规律，训练后补充蛋白质。', mealExample: '鸡胸肉、米饭、青菜', source: 'manual', version: 1,
  confirmedBy: 'C-001', confirmedAt: '2026-11-08T20:30:00',
};
const N001 = {
  id: 'N-001', studentId: 'T-001', coachId: 'C-001', status: 'draft', goal: 'AI 模拟饮食目标',
  body: 'AI 模拟正文', mealExample: '模拟餐食', source: 'ai-stub', realGeneration: false,
};
const recordList = [
  { id: 'R-001', studentId: 'T-001', type: 'TRAINING', planId: 'P-001', requiredSets: 3, completedSets: 2, feeling: '偏累', recordDate: '2026-11-10', planSnapshot: '哑铃卧推 3组×10次 12kg', createdAt: '2026-11-10T10:00:00' },
  { id: 'M-001', studentId: 'T-001', type: 'MEAL', adviceId: 'N-002', mealTime: '午餐', mealText: '鸡胸肉、米饭、青菜', recordDate: '2026-11-10', createdAt: '2026-11-10T12:10:00' },
  { id: 'W-001', studentId: 'T-001', type: 'WEIGHT', weightKg: 61.5, recordDate: '2026-11-03', createdAt: '2026-11-03T07:00:00' },
  { id: 'W-002', studentId: 'T-001', type: 'WEIGHT', weightKg: 62.5, recordDate: '2026-11-10', createdAt: '2026-11-10T07:00:00' },
];
const threadList = [{
  id: 'Q-001', recordId: 'R-001', studentId: 'T-001', content: '第三组没完成，需要补练吗？', createdAt: '2026-11-11T10:00:00',
  feedbacks: [{ id: 'F-001', questionId: 'Q-001', coachId: 'C-001', content: '本周不补练，下周期降低组数', createdAt: '2026-11-11T11:00:00' }],
}];
const progressPayload = {
  studentId: 'T-001', planId: 'P-001', completionRate: 67, requiredSets: 3, completedSets: 2, completionMessage: null,
  weight: { start: 61.5, end: 62.5, change: 1.0, message: null },
  history: [{ plan: P001, records: recordList.filter((r) => r.planId === 'P-001'), questions: threadList }],
};

export function startTestServer() {
  const sessions = new Map();
  let force401 = false;
  let plans = [D001, P001];
  let advices = [N001, N002];
  let relationships = [{ id: 'REL-001', coachId: 'C-001', studentId: 'T-001', status: 'ACTIVE', createdAt: '2026-11-01T09:00:00' }];

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;

    if (path === '/__test/force401') {
      if (req.method === 'POST') force401 = true;
      if (req.method === 'DELETE') force401 = false;
      return json(res, 200, { force401 });
    }

    if (path.startsWith('/api/')) {
      return handleApi(req, res, path, url, {
        sessions, force401: () => force401,
        get plans() { return plans; }, set plans(value) { plans = value; },
        get advices() { return advices; }, set advices(value) { advices = value; },
        get relationships() { return relationships; }, set relationships(value) { relationships = value; },
      });
    }

    let file = path === '/' ? '/index.html' : path;
    const safe = normalize(file).replace(/^(\.\.(\/|\\|$))+/, '');
    const full = join(STATIC_ROOT, safe);
    if (!full.startsWith(STATIC_ROOT) || !existsSync(full) || statSync(full).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
    res.end(readFileSync(full));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: 'http://127.0.0.1:' + port,
        sessions,
        force401: (value) => { force401 = value; },
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function json(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function empty204(res) {
  res.writeHead(204);
  res.end();
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
  });
}

async function handleApi(req, res, path, url, state) {
  const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};

  if (path === '/api/auth/login' && req.method === 'POST') {
    const account = ACCOUNTS[body.username];
    if (!account || account.password !== body.password) {
      return json(res, 401, { error: '账号或密码错误', code: 'AUTH_INVALID' });
    }
    const token = account.token + '-' + Date.now();
    state.sessions.set(token, { username: body.username, role: account.role, displayName: account.displayName, accountId: account.accountId });
    return json(res, 200, { token, accountId: account.accountId, role: account.role, username: body.username, displayName: account.displayName });
  }

  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const user = state.sessions.get(token);

  if (path === '/api/auth/logout' && req.method === 'POST') {
    if (user) state.sessions.delete(token);
    return empty204(res);
  }

  if (path === '/api/auth/me') {
    if (!user) return json(res, 401, { error: '未认证', code: 'AUTH_REQUIRED' });
    return json(res, 200, { accountId: user.accountId, username: user.username, role: user.role, displayName: user.displayName, enabled: true });
  }

  if (!user) return json(res, 401, { error: '未认证', code: 'AUTH_REQUIRED' });
  if (state.force401()) return json(res, 401, { error: '会话已失效，请重新登录', code: 'AUTH_REQUIRED' });

  if (path === '/api/catalog/exercises') return json(res, 200, { exercises: exerciseList });
  if (path === '/api/profile/me') {
    if (req.method === 'PUT') return empty204(res);
    return json(res, 200, { goal: '增肌', experience: '初级', sessionsPerWeek: 3, equipment: '哑铃' });
  }
  if (path === '/api/profile/students/T-001') return json(res, 200, { goal: '增肌', experience: '初级', sessionsPerWeek: 3, equipment: '哑铃' });
  if (path === '/api/coach/profile/me') return json(res, 200, { displayName: '王教练', bio: '专注基础力量' });
  if (path === '/api/coach/profile' && req.method === 'PUT') return empty204(res);
  if (path === '/api/relationships/student/me/coach') return json(res, 200, { coach: { id: 'C-001', username: 'c001', displayName: '王教练' } });
  if (path === '/api/relationships/coach/me/students') return json(res, 200, { students: [{ id: 'T-001', username: 't001', displayName: '林小测' }] });
  if (path === '/api/student/plans') return json(res, 200, { plans: [P001] });
  if (path === '/api/student/plans/P-001') return json(res, 200, P001);
  if (path === '/api/student/nutrition') return json(res, 200, { advices: [N002] });
  if (path === '/api/student/records') return json(res, 200, { records: recordList });
  if (path === '/api/student/feedback/history') return json(res, 200, { threads: threadList });
  if (path === '/api/student/progress') return json(res, 200, progressPayload);

  if (path === '/api/admin/accounts' && req.method === 'GET') return json(res, 200, { accounts: accountList });
  if (path === '/api/admin/accounts' && req.method === 'POST') {
    const created = { id: 'C-009', username: body.username, role: body.role, displayName: body.displayName, enabled: true };
    accountList.push(created);
    return json(res, 201, created);
  }
  if (path.match(/^\/api\/admin\/accounts\/[^/]+\/role$/) && req.method === 'PATCH') {
    return json(res, 200, { id: path.split('/')[4], role: body.role, enabled: true });
  }
  if (path.match(/^\/api\/admin\/accounts\/[^/]+\/status$/) && req.method === 'PATCH') {
    return json(res, 200, { id: path.split('/')[4], role: '学员', enabled: body.enabled });
  }
  if (path === '/api/admin/catalog/exercises' && req.method === 'POST') {
    const created = { id: 'ACT-009', name: body.name, enabled: true };
    exerciseList.push(created);
    return json(res, 201, created);
  }
  if (path.match(/^\/api\/admin\/catalog\/exercises\/[^/]+\/status$/) && req.method === 'PATCH') {
    return json(res, 200, { id: path.split('/')[5], name: '动作', enabled: body.enabled });
  }
  if (path === '/api/admin/relationships' && req.method === 'POST') {
    const relation = { id: 'REL-002', coachId: body.coachId, studentId: body.studentId, status: 'ACTIVE', createdAt: '2026-12-09T10:00:00', endedAt: null };
    state.relationships.push(relation);
    return json(res, 201, relation);
  }
  if (path.match(/^\/api\/relationships\/[^/]+\/end$/) && req.method === 'POST') {
    return json(res, 200, { id: path.split('/')[3], status: 'ENDED', endedAt: '2026-12-09T10:00:00' });
  }
  if (path === '/api/admin/demo/reset' && req.method === 'POST') {
    return json(res, 200, { accounts: 6, relationships: 1, plans: 2, nutrition: 2, records: 4, questions: 1, feedback: 1 });
  }

  if (path === '/api/coach/students/T-001/plans' && req.method === 'GET') return json(res, 200, { plans: state.plans });
  if (path === '/api/coach/students/T-001/plans' && req.method === 'POST') {
    const created = { id: 'D-100', studentId: 'T-001', status: 'draft', source: 'manual', trainingDate: body.trainingDate, items: body.items || [] };
    state.plans = [created, ...state.plans];
    return json(res, 201, created);
  }
  if (path === '/api/coach/students/T-001/plans/ai-draft' && req.method === 'POST') {
    const created = { ...D002, items: body.items || planItems };
    state.plans = [created, ...state.plans.filter((plan) => plan.id !== created.id)];
    return json(res, 201, created);
  }
  if (path.match(/^\/api\/coach\/plans\/[^/]+\/publish$/) && req.method === 'POST') {
    const id = path.split('/')[4];
    const plan = state.plans.find((item) => item.id === id);
    if (plan && plan.source === 'ai-stub') return json(res, 409, { error: '模拟 AI 草稿不可直接发布，请先转为人工内容', code: 'CONFLICT' });
    return json(res, 200, { ...(plan || {}), id, status: 'published', confirmedBy: 'C-001', confirmedAt: '2026-12-09T10:00:00' });
  }
  if (path.match(/^\/api\/coach\/plans\/[^/]+\/discard$/) && req.method === 'POST') {
    return json(res, 200, { id: path.split('/')[4], status: 'discarded' });
  }
  if (path.match(/^\/api\/coach\/plans\/[^/]+\/adopt-as-manual$/) && req.method === 'POST') {
    const id = path.split('/')[4];
    const plan = state.plans.find((item) => item.id === id) || D002;
    const updated = { ...plan, id, source: 'manual' };
    state.plans = state.plans.map((item) => item.id === id ? updated : item);
    return json(res, 200, updated);
  }
  if (path.match(/^\/api\/coach\/plans\/[^/]+$/) && req.method === 'PUT') {
    const id = path.split('/')[4];
    return json(res, 200, { id, status: 'draft', source: 'manual', trainingDate: '2026-11-16', items: body.items || [] });
  }

  if (path === '/api/coach/students/T-001/nutrition' && req.method === 'GET') return json(res, 200, { advices: state.advices });
  if (path === '/api/coach/students/T-001/nutrition' && req.method === 'POST') {
    const created = { id: 'N-100', studentId: 'T-001', status: 'draft', source: 'manual', goal: body.goal, body: body.body, mealExample: body.mealExample };
    state.advices = [created, ...state.advices];
    return json(res, 201, created);
  }
  if (path === '/api/coach/students/T-001/nutrition/ai-draft' && req.method === 'POST') {
    const created = { ...N001, id: 'N-101' };
    state.advices = [created, ...state.advices];
    return json(res, 201, created);
  }
  if (path.match(/^\/api\/coach\/nutrition\/[^/]+\/publish$/) && req.method === 'POST') {
    const id = path.split('/')[4];
    const advice = state.advices.find((item) => item.id === id) || N002;
    if (advice.source === 'ai-stub') return json(res, 409, { error: '模拟 AI 草稿不可直接发布，请先转为人工内容', code: 'CONFLICT' });
    return json(res, 200, { ...advice, id, status: 'published', confirmedBy: 'C-001', confirmedAt: '2026-12-09T10:00:00' });
  }
  if (path.match(/^\/api\/coach\/nutrition\/[^/]+\/discard$/) && req.method === 'POST') {
    return json(res, 200, { id: path.split('/')[4], status: 'discarded' });
  }
  if (path.match(/^\/api\/coach\/nutrition\/[^/]+\/adopt-as-manual$/) && req.method === 'POST') {
    const id = path.split('/')[4];
    const advice = state.advices.find((item) => item.id === id) || N001;
    const updated = { ...advice, id, source: 'manual' };
    state.advices = state.advices.map((item) => item.id === id ? updated : item);
    return json(res, 200, updated);
  }
  if (path.match(/^\/api\/coach\/nutrition\/[^/]+$/) && req.method === 'PUT') {
    return json(res, 200, { id: path.split('/')[4], status: 'draft', source: 'manual', goal: body.goal, body: body.body, mealExample: body.mealExample });
  }

  if (path === '/api/coach/students/T-001/records') return json(res, 200, { records: recordList });
  if (path === '/api/coach/students/T-001/feedback') return json(res, 200, { threads: threadList });
  if (path === '/api/coach/students/T-001/progress') return json(res, 200, progressPayload);
  if (path.match(/^\/api\/student\/records\/(training|meal|weight)$/) && req.method === 'POST') {
    return json(res, 201, { id: 'R-100', studentId: 'T-001', type: path.split('/')[4].toUpperCase(), ...body });
  }
  if (path.match(/^\/api\/student\/records\/[^/]+\/questions$/) && req.method === 'POST') {
    return json(res, 201, { id: 'Q-002', content: body.content, feedbacks: [] });
  }
  if (path.match(/^\/api\/coach\/questions\/[^/]+\/reply$/) && req.method === 'POST') {
    return json(res, 201, { id: 'F-002', content: body.content });
  }

  return json(res, 404, { error: '未实现', code: 'NOT_FOUND' });
}
