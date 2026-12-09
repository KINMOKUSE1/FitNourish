import { esc } from './format.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function toast(message, type = '') {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;
  const node = document.createElement('div');
  node.className = 'toast ' + type;
  node.textContent = message;
  stack.appendChild(node);
  setTimeout(() => node.remove(), 4200);
}

export function busy(button, active, label) {
  if (!button) return;
  if (active) {
    button.dataset.originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = label || '处理中…';
  } else {
    button.disabled = false;
    if (button.dataset.originalLabel) button.textContent = button.dataset.originalLabel;
  }
}

export function loadingHtml(label = '正在从后端读取数据…') {
  return '<div class="loading-card"><span class="spinner"></span>' + esc(label) + '</div>';
}

export function errorMessage(error) {
  if (!error) return '未知错误';
  if (error.status === 504 || error.code === 'AI_UNAVAILABLE') return 'AI 服务不可用：' + (error.message || '请稍后重试，可改用人工编写。');
  if (error.status === 403 || error.code === 'FORBIDDEN') return (error.message || '权限不足') + '（服务端已拒绝）';
  if (error.status === 401) return error.message || '会话已失效，请重新登录';
  if (error.status === 0 || error.code === 'NETWORK') return error.message || '无法连接后端服务';
  return error.message || ('请求失败（HTTP ' + (error.status || '?') + '）');
}

export function errorHtml(error, actionLabel = '重试') {
  return '<div class="error-state"><strong>读取失败</strong><span>' + esc(errorMessage(error)) +
    '</span>' + (actionLabel ? '<br><button class="btn btn-sm btn-ghost" data-action="retry">' + esc(actionLabel) + '</button>' : '') + '</div>';
}

export function emptyHtml(title = '暂无数据', desc = '后端当前未返回记录。') {
  return '<div class="empty-state"><strong>' + esc(title) + '</strong><p>' + esc(desc) + '</p></div>';
}

export function noticeHtml(type, message) {
  return '<div class="notice notice-' + type + '">' + esc(message) + '</div>';
}

export function formValues(form) {
  const data = {};
  for (const [key, value] of new FormData(form).entries()) {
    if (typeof value === 'string') data[key] = value.trim();
  }
  return data;
}

export function requireFields(values, fields) {
  const missing = fields.filter(([name]) => !values[name]);
  return missing.map(([, label]) => label);
}

export function statusPill(status) {
  const key = String(status || '').toLowerCase();
  const cls = key === 'published' || key === 'active' ? 'pill-green'
    : key === 'draft' ? 'pill-amber'
      : key === 'discarded' || key === 'ended' ? 'pill-neutral'
        : 'pill-neutral';
  const labels = { draft: '草稿', published: '已发布', discarded: '已放弃', active: '生效', ended: '已结束' };
  return '<span class="pill ' + cls + '">' + esc(labels[key] || status || '—') + '</span>';
}

export function aiPill(obj) {
  return obj ? '<span class="pill pill-ai">AI 模拟数据</span>' : '';
}

export function renderInto(root, html) {
  root.innerHTML = html;
}

export function debounce(fn, wait = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function pageHead(title, description, actionsHtml = '') {
  return '<div class="page-head"><div><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div>' +
    (actionsHtml ? '<div class="page-head-actions">' + actionsHtml + '</div>' : '') + '</div>';
}
