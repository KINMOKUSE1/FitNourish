export const ROLE_LABELS = { student: '学员', coach: '教练', admin: '管理员' };
export const ROLE_ALIASES = {
  '学员': 'student', 'student': 'student', 'STUDENT': 'student',
  '教练': 'coach', 'coach': 'coach', 'COACH': 'coach',
  '管理员': 'admin', 'admin': 'admin', 'ADMIN': 'admin',
};

export function normalizeRole(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  return ROLE_ALIASES[text] || ROLE_ALIASES[text.toLowerCase()] || null;
}

/**
 * 每个入口声明允许的角色。渲染导航时只取当前角色允许的项；
 * 路由守卫再次调用 canAccess，避免仅靠隐藏入口。
 */
export const ROUTES = {
  overview:   { label: '工作台', kicker: 'OVERVIEW', icon: '◈', group: '总览', roles: ['student', 'coach', 'admin'] },
  profile:    { label: '我的档案', kicker: 'PROFILE', icon: '◔', group: '档案', roles: ['student'] },
  students:   { label: '我的学员', kicker: 'CLIENTS', icon: '◍', group: '学员', roles: ['coach'] },
  plans:      { label: '训练计划', kicker: 'TRAINING', icon: '▤', group: '训练', roles: ['student'] },
  workout:    { label: '训练编排', kicker: 'WORKOUT', icon: '▥', group: '训练', roles: ['coach'] },
  aiWorkout:  { label: 'AI 训练草稿', kicker: 'AI WORKOUT', icon: '✦', group: '训练', roles: ['coach'] },
  nutrition:  { label: '饮食建议', kicker: 'NUTRITION', icon: '◎', group: '营养', roles: ['student', 'coach'] },
  records:    { label: '执行记录', kicker: 'RECORDS', icon: '▦', group: '执行', roles: ['student', 'coach'] },
  feedback:   { label: '沟通反馈', kicker: 'FEEDBACK', icon: '✎', group: '执行', roles: ['student', 'coach'] },
  progress:   { label: '进度查看', kicker: 'PROGRESS', icon: '◫', group: '执行', roles: ['student', 'coach'] },
  accounts:   { label: '账号管理', kicker: 'ACCOUNTS', icon: '◉', group: '管理', roles: ['admin'] },
  relationships: { label: '指导关系', kicker: 'RELATIONSHIPS', icon: '⇄', group: '管理', roles: ['admin'] },
  exercises:  { label: '公共动作', kicker: 'CATALOG', icon: '◌', group: '管理', roles: ['admin'] },
  demo:       { label: '演示数据', kicker: 'DEMO DATA', icon: '⟳', group: '管理', roles: ['admin'] },
};

export function navForRole(role) {
  const key = normalizeRole(role);
  if (!key) return [];
  return Object.entries(ROUTES)
    .filter(([, route]) => route.roles.includes(key))
    .map(([routeKey, route]) => ({ key: routeKey, ...route }));
}

export function canAccess(role, routeKey) {
  const key = normalizeRole(role);
  const route = ROUTES[routeKey];
  return Boolean(key && route && route.roles.includes(key));
}

export function defaultRoute(role) {
  const items = navForRole(role);
  return items.length ? items[0].key : null;
}

export function routeMeta(routeKey) {
  return ROUTES[routeKey] || null;
}
