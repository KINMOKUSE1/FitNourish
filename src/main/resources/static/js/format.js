export const STATUS_LABELS = {
  draft: '草稿', published: '已发布', discarded: '已放弃',
  active: '生效', ended: '已结束', disabled: '停用', enabled: '启用',
};

export const SOURCE_LABELS = {
  'ai-stub': 'AI 模拟数据', 'ai-real': 'AI 生成（真实）', 'ai': 'AI 生成', 'manual': '人工编写',
};

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function get(obj, path) {
  if (!obj) return undefined;
  return String(path).split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

export function pick(obj, ...paths) {
  for (const path of paths) {
    const value = get(obj, path);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

const LIST_KEYS = ['items', 'list', 'plans', 'records', 'accounts', 'exercises', 'students',
  'advices', 'advice', 'nutrition', 'feedback', 'history', 'relationships', 'questions',
  'replies', 'results', 'entries', 'threads', 'data'];

export function extractList(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const key of LIST_KEYS) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  for (const key of LIST_KEYS) {
    const nested = payload[key];
    if (nested && typeof nested === 'object') {
      for (const inner of LIST_KEYS) {
        if (Array.isArray(nested[inner])) return nested[inner];
      }
    }
  }
  for (const value of Object.values(payload)) {
    if (Array.isArray(value)) return value;
  }
  return [];
}

export function unwrap(payload, keys = ['data', 'result']) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  for (const key of keys) {
    if (payload[key] && typeof payload[key] === 'object' && !Array.isArray(payload[key])) return payload[key];
  }
  return payload;
}

export function idOf(obj, ...extra) {
  return pick(obj, ...extra, 'id', 'planId', 'adviceId', 'nutritionId', 'accountId', 'relationshipId',
    'studentId', 'exerciseId', 'recordId', 'questionId', 'userId', 'username');
}

export function nameOf(obj) {
  return pick(obj, 'displayName', 'name', 'title', 'username', 'studentName', 'coachName', 'label') || idOf(obj) || '未命名';
}

export function statusOf(obj) {
  return String(pick(obj, 'status', 'state') || '').toLowerCase();
}

export function statusLabel(status) {
  const key = String(status || '').toLowerCase();
  return STATUS_LABELS[key] || (status ? String(status) : '—');
}

export function sourceOf(obj) {
  return String(pick(obj, 'source', 'draftSource', 'generationSource', 'origin') || '').toLowerCase();
}

export function sourceLabel(source) {
  const key = String(source || '').toLowerCase();
  return SOURCE_LABELS[key] || (source ? String(source) : '');
}

export function isAiStub(obj) {
  if (!obj) return false;
  const source = sourceOf(obj);
  if (source === 'manual') return false;
  if (source.includes('stub') || source.includes('mock') || source.includes('sim')) return true;
  if (obj.realGeneration === false) return true;
  if (obj.aiSimulated === true || obj.simulated === true) return true;
  return false;
}

export function itemsOf(plan) {
  if (!plan || typeof plan !== 'object') return [];
  for (const key of ['items', 'planItems', 'entries', 'exercises']) {
    if (Array.isArray(plan[key])) return plan[key];
  }
  if (plan.exercise || plan.trainingDate || plan.date) return [plan];
  return [];
}

export function totalSets(items) {
  return (items || []).reduce((sum, item) => sum + (Number(pick(item, 'sets', 'requiredSets')) || 0), 0);
}

export function fmtDate(value) {
  if (!value) return '—';
  const text = String(value);
  const date = new Date(text.length <= 10 ? text + 'T00:00:00' : text);
  if (Number.isNaN(date.getTime())) return text;
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function fmtDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

export function num(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function percent(value) {
  const parsed = num(value);
  if (parsed === null) return null;
  const normalized = parsed > 0 && parsed <= 1 && !Number.isInteger(parsed) ? parsed * 100 : parsed;
  return Math.round(normalized);
}

export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function studentRef(item) {
  if (!item || typeof item !== 'object') return { id: null, name: '—', raw: item };
  const nested = item.student && typeof item.student === 'object' ? item.student : null;
  const id = pick(item, 'studentId') || (nested && idOf(nested)) || idOf(item);
  return {
    id,
    name: nested ? nameOf(nested) : (pick(item, 'studentName', 'displayName', 'name', 'username') || id || '未命名学员'),
    username: pick(item, 'studentUsername', 'username') || (nested && pick(nested, 'username')),
    raw: item,
  };
}

export function exerciseRef(item) {
  const nested = item && item.exercise && typeof item.exercise === 'object' ? item.exercise : null;
  return {
    id: pick(item, 'exerciseId', 'actId') || (nested && idOf(nested)) || idOf(item),
    name: nested ? nameOf(nested) : (pick(item, 'name', 'exerciseName', 'label') || idOf(item) || '未命名动作'),
    enabled: item?.enabled !== false,
    raw: item,
  };
}

export function fmtWeight(value) {
  const parsed = num(value);
  return parsed === null ? '—' : parsed + ' kg';
}
