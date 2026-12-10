import { createSessionStore } from './session.js';
import { createApi } from './api.js';
import { normalizeRole, navForRole, canAccess, defaultRoute, routeMeta, ROLE_LABELS } from './nav.js';
import { $, toast, busy, errorHtml } from './ui.js';
import * as studentViews from './views/student.js';
import * as coachViews from './views/coach.js';
import * as adminViews from './views/admin.js';

const session = createSessionStore(globalThis.sessionStorage);
let currentUser = null;
let pendingNotice = '';

const api = createApi({
  session,
  onUnauthorized: () => {
    currentUser = null;
    pendingNotice = '会话已失效，请重新登录。';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    showLogin(pendingNotice);
  },
});

const VIEWS = {
  student: {
    overview: studentViews.mountOverview,
    profile: studentViews.mountProfile,
    plans: studentViews.mountPlans,
    nutrition: studentViews.mountNutrition,
    records: studentViews.mountRecords,
    feedback: studentViews.mountFeedback,
    progress: studentViews.mountProgress,
  },
  coach: {
    overview: coachViews.mountOverview,
    students: coachViews.mountStudents,
    workout: coachViews.mountWorkout,
    aiWorkout: coachViews.mountAiWorkout,
    nutrition: coachViews.mountNutrition,
    records: coachViews.mountRecords,
    feedback: coachViews.mountFeedback,
    progress: coachViews.mountProgress,
  },
  admin: {
    overview: adminViews.mountOverview,
    accounts: adminViews.mountAccounts,
    relationships: adminViews.mountRelationships,
    exercises: adminViews.mountExercises,
    demo: adminViews.mountDemo,
  },
};

function showLogin(notice = '') {
  document.getElementById('boot')?.setAttribute('hidden', '');
  document.getElementById('app-shell').setAttribute('hidden', '');
  document.getElementById('login-view').removeAttribute('hidden');
  const box = document.getElementById('login-notice');
  if (notice) {
    box.textContent = notice;
    box.className = notice.includes('失效') || notice.includes('失败') || notice.includes('错误')
      ? 'notice notice-error' : 'notice notice-info';
    box.removeAttribute('hidden');
  } else {
    box.setAttribute('hidden', '');
    box.textContent = '';
  }
  document.body.classList.remove('nav-open');
}

function showApp() {
  document.getElementById('boot')?.setAttribute('hidden', '');
  document.getElementById('login-view').setAttribute('hidden', '');
  document.getElementById('app-shell').removeAttribute('hidden');
}

function userName() {
  return currentUser?.displayName || currentUser?.username || '未登录';
}

function renderChrome() {
  const role = currentUser.role;
  document.getElementById('user-name').textContent = userName();
  document.getElementById('user-role').textContent = ROLE_LABELS[role] || role;
  document.getElementById('user-avatar').textContent = (userName()[0] || '?').toUpperCase();
  document.getElementById('ai-mode-badge').hidden = role !== 'coach';

  const items = navForRole(role);
  let lastGroup = '';
  const navHtml = items.map((item) => {
    const group = item.group !== lastGroup ? '<div class="nav-group-label">' + item.group + '</div>' : '';
    lastGroup = item.group;
    return group + '<a class="nav-link" data-route="' + item.key + '" href="#/' + item.key + '"><span class="nav-icon">' +
      item.icon + '</span><span>' + item.label + '</span></a>';
  }).join('');
  document.getElementById('side-nav').innerHTML = navHtml;
}

function setActiveNav(routeKey) {
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('active', link.dataset.route === routeKey);
  });
}

function currentRouteKey() {
  const raw = location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return defaultRoute(currentUser?.role);
  return raw;
}

function pageContext() {
  return {
    api,
    session,
    user: currentUser,
    role: currentUser.role,
    reload: () => route(),
    go: (key) => { location.hash = '#/' + key; },
  };
}

async function route() {
  if (!currentUser) { showLogin(pendingNotice); return; }
  const key = currentRouteKey();
  const role = currentUser.role;
  const meta = routeMeta(key);
  const view = VIEWS[role]?.[key];

  if (!meta || !view || !canAccess(role, key)) {
    setActiveNav('');
    document.getElementById('page-kicker').textContent = 'ACCESS';
    document.getElementById('page-title').textContent = '无权进入';
    document.getElementById('main-view').innerHTML = '<div class="card role-gate"><span class="pill pill-red">403</span>' +
      '<h2>当前角色没有这个入口</h2><p class="muted">' + (ROLE_LABELS[role] || role) +
      ' 只能访问自己的功能。服务端仍会再次校验权限。</p><a class="btn btn-primary" href="#/' + defaultRoute(role) + '">返回工作台</a></div>';
    return;
  }

  setActiveNav(key);
  document.getElementById('page-kicker').textContent = meta.kicker;
  document.getElementById('page-title').textContent = meta.label;
  const main = document.getElementById('main-view');
  main.innerHTML = '<div class="loading-card"><span class="spinner"></span>正在加载…</div>';
  main.focus({ preventScroll: true });
  try {
    await view(main, pageContext());
  } catch (error) {
    main.innerHTML = errorHtml(error);
    main.querySelector('[data-action="retry"]')?.addEventListener('click', () => route());
  }
  document.body.classList.remove('nav-open');
}

async function readMe() {
  const payload = await api.get('/api/auth/me', { skipUnauthorized: true });
  const me = payload?.user || payload?.data || payload;
  const role = normalizeRole(me?.role);
  if (!role) throw new Error('服务端未返回可识别的角色');
  return {
    username: me.username || currentUser?.username,
    displayName: me.displayName || me.username || currentUser?.displayName,
    role,
  };
}

async function boot() {
  const stored = session.read();
  if (!stored?.token) {
    showLogin('');
    return;
  }
  try {
    const me = await readMe();
    currentUser = me;
    session.save({ token: stored.token, ...me });
    showApp();
    renderChrome();
    await route();
  } catch (error) {
    if (error.status === 401) {
      session.clear();
      showLogin('会话已失效，请重新登录。');
    } else {
      showLogin('无法确认当前会话：' + error.message);
    }
  }
}

function bindLogin() {
  const form = document.getElementById('login-form');
  const username = document.getElementById('login-username');
  const password = document.getElementById('login-password');
  const submit = document.getElementById('login-submit');
  const notice = document.getElementById('login-notice');

  document.querySelectorAll('[data-demo-user]').forEach((button) => {
    button.addEventListener('click', () => {
      username.value = button.dataset.demoUser;
      password.value = 'demo1234';
      password.focus();
      notice.setAttribute('hidden', '');
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const account = username.value.trim();
    const secret = password.value;
    if (!account || !secret) {
      notice.textContent = '请输入账号和密码。';
      notice.className = 'notice notice-error';
      notice.removeAttribute('hidden');
      return;
    }
    busy(submit, true, '登录中…');
    notice.setAttribute('hidden', '');
    try {
      const payload = await api.post('/api/auth/login', { username: account, password: secret }, { skipUnauthorized: true });
      const token = payload?.token || payload?.accessToken;
      if (!token) throw new Error('登录响应缺少 token，未建立会话');
      let role = normalizeRole(payload?.role);
      const user = {
        username: payload?.username || account,
        displayName: payload?.displayName || payload?.username || account,
        role,
      };
      session.save({ token, ...user });
      if (!role) {
        const me = await readMe();
        role = me.role;
        Object.assign(user, me);
        session.save({ token, ...user });
      }
      currentUser = user;
      password.value = '';
      showApp();
      renderChrome();
      const target = '#/' + defaultRoute(role);
      if (location.hash === target) await route();
      else location.hash = target;
      busy(submit, false);
    } catch (error) {
      session.clear();
      currentUser = null;
      notice.textContent = error.message || '登录失败';
      notice.className = 'notice notice-error';
      notice.removeAttribute('hidden');
      toast(error.message || '登录失败', 'error');
      busy(submit, false);
    }
  });
}

async function logout() {
  const button = document.getElementById('logout-btn');
  busy(button, true, '退出中…');
  let backendFailed = null;
  try {
    await api.post('/api/auth/logout', undefined, { skipUnauthorized: true });
  } catch (error) {
    backendFailed = error;
  } finally {
    session.clear();
    currentUser = null;
    pendingNotice = backendFailed
      ? '本地会话已清除，但后端退出请求失败：' + backendFailed.message
      : '已退出登录。此后再访问业务数据，服务端将返回未认证。';
    showLogin(pendingNotice);
    if (location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
    }
    busy(button, false);
  }
}

function bindShell() {
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('menu-toggle').addEventListener('click', () => document.body.classList.toggle('nav-open'));
  const backdrop = document.createElement('div');
  backdrop.className = 'mobile-backdrop';
  backdrop.addEventListener('click', () => document.body.classList.remove('nav-open'));
  document.body.appendChild(backdrop);
  window.addEventListener('hashchange', () => { if (currentUser) route(); });
}

// 测试与调试可读取当前状态；不暴露密码或 token。
window.__fitNourish = {
  get role() { return currentUser?.role || null; },
  get user() { return currentUser ? { ...currentUser } : null; },
  route,
  session,
  navForRole,
};

bindLogin();
bindShell();
boot();
