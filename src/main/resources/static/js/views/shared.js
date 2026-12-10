import {
  esc, pick, nameOf, idOf, itemsOf, sourceOf, sourceLabel, isAiStub, statusOf,
  statusLabel, totalSets, fmtDate, fmtDateTime, studentRef, exerciseRef,
} from '../format.js';
import { emptyHtml } from '../ui.js';

export async function loadStudents(api) {
  const payload = await api.get('/api/relationships/coach/me/students');
  const list = Array.isArray(payload) ? payload : (payload?.students || payload?.items || payload?.list || payload?.data || []);
  return list.map(studentRef).filter((student) => student.id);
}

export function studentPicker(students, selectedId = '', { id = 'student-select', label = '选择学员', required = true } = {}) {
  const options = students.map((student) =>
    '<option value="' + esc(student.id) + '"' + (String(student.id) === String(selectedId) ? ' selected' : '') + '>' +
    esc(student.name) + ' · ' + esc(student.id) + '</option>').join('');
  return '<label class="field"><span>' + esc(label) + '</span><select id="' + esc(id) + '" ' + (required ? 'required' : '') + '>' +
    (students.length ? '<option value="">请选择</option>' + options : '<option value="">后端未返回负责学员</option>') +
    '</select></label>';
}

export function studentEmpty(students) {
  if (students.length) return '';
  return '<div class="notice notice-info">后端当前没有返回你的负责学员。请先由管理员建立指导关系，或确认演示数据已初始化。</div>';
}

export function sourcePill(plan) {
  const source = sourceOf(plan);
  if (!source) return '';
  if (isAiStub(plan)) return '<span class="pill pill-ai">AI 模拟数据</span>';
  if (source.includes('ai')) return '<span class="pill pill-blue">AI 生成草稿</span>';
  if (source.includes('manual')) return '<span class="pill pill-green">人工编写</span>';
  return '<span class="pill pill-neutral">' + esc(sourceLabel(source)) + '</span>';
}

export function statusPill(plan) {
  const status = statusOf(plan);
  const map = { draft: ['pill-amber', '草稿'], published: ['pill-green', '已发布'], discarded: ['pill-neutral', '已放弃'] };
  const [cls, label] = map[status] || ['pill-neutral', statusLabel(status)];
  return '<span class="pill ' + cls + '">' + esc(label) + '</span>';
}

export function itemsTable(plan, compact = false) {
  const items = itemsOf(plan);
  if (!items.length) return '<p class="hint">该计划没有动作条目。</p>';
  const rows = items.map((item) => {
    const exercise = pick(item, 'exerciseName', 'name', 'exercise.name', 'exercise') || '—';
    const sets = pick(item, 'sets', 'requiredSets');
    const reps = pick(item, 'reps', 'repetitions');
    const weight = pick(item, 'weightKg', 'weight');
    return '<tr><td>' + esc(exercise) + '</td><td>' + esc(sets ?? '—') + '</td><td>' + esc(reps ?? '—') +
      '</td><td>' + esc(weight ?? '—') + (weight !== undefined && weight !== null ? ' kg' : '') + '</td></tr>';
  }).join('');
  return '<div class="table-wrap"><table><thead><tr><th>动作</th><th>组数</th><th>次数</th><th>建议重量</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>' + (compact ? '' : '');
}

export function planMeta(plan) {
  const date = pick(plan, 'trainingDate', 'date');
  const confirmedBy = pick(plan, 'confirmedBy', 'publisherName', 'publishedBy');
  const confirmedAt = pick(plan, 'confirmedAt', 'publishedAt');
  const bits = [];
  if (date) bits.push('<span class="chip">训练日期 <b>' + esc(fmtDate(date)) + '</b></span>');
  const sets = totalSets(itemsOf(plan));
  if (sets) bits.push('<span class="chip">合计组数 <b>' + esc(sets) + '</b></span>');
  if (confirmedBy) bits.push('<span class="chip">确认人 <b>' + esc(confirmedBy) + '</b></span>');
  if (confirmedAt) bits.push('<span class="chip">确认时间 <b>' + esc(fmtDateTime(confirmedAt)) + '</b></span>');
  return bits.join('');
}

export function planCard(plan, { detailKey = '', extraActions = '' } = {}) {
  const id = idOf(plan, 'planId');
  const title = pick(plan, 'title', 'name') || ('训练计划 ' + (id ? '#' + id : ''));
  return '<div class="list-item"><div class="list-item-main"><strong>' + esc(title) + ' ' + sourcePill(plan) + ' ' + statusPill(plan) +
    '</strong><div class="record-snapshot">' + planMeta(plan) + '</div>' +
    (itemsOf(plan).length ? '<div style="margin-top:8px">' + itemsTable(plan) + '</div>' : '') +
    (id ? '<div data-plan-detail="' + esc(id) + '"></div>' : '') +
    '</div><div class="list-item-actions">' +
    (id ? '<button class="btn btn-sm btn-ghost" data-action="plan-detail" data-id="' + esc(id) + '">查看详情</button>' : '') +
    extraActions + '</div></div>';
}

export async function bindPlanDetail(root, api, containerSelector = '[data-plan-detail]') {
  root.querySelectorAll('[data-action="plan-detail"]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.id;
      const target = root.querySelector('[data-plan-detail="' + CSS.escape(id) + '"]');
      if (!target) return;
      target.innerHTML = '<p class="hint">正在读取计划详情…</p>';
      try {
        const payload = await api.get('/api/student/plans/' + encodeURIComponent(id));
        const plan = payload?.plan || payload?.data || payload;
        target.innerHTML = itemsTable(plan);
      } catch (error) {
        target.innerHTML = '<p class="hint">' + esc(error.message || '详情读取失败') + '</p>';
      }
    });
  });
}

export function adviceMeta(advice) {
  const confirmedBy = pick(advice, 'confirmedBy', 'publisherName', 'publishedBy');
  const confirmedAt = pick(advice, 'confirmedAt', 'publishedAt');
  const bits = [];
  if (confirmedBy) bits.push('<span class="chip">确认人 <b>' + esc(confirmedBy) + '</b></span>');
  if (confirmedAt) bits.push('<span class="chip">确认时间 <b>' + esc(fmtDateTime(confirmedAt)) + '</b></span>');
  return bits.join('');
}

export function adviceCard(advice, { actions = '' } = {}) {
  const id = idOf(advice, 'adviceId');
  const goal = pick(advice, 'goal', 'title') || '未填写饮食目标';
  const body = pick(advice, 'body', 'content', 'advice') || '';
  const meal = pick(advice, 'mealExample', 'meal', 'example') || '';
  return '<div class="list-item"><div class="list-item-main"><strong>' + esc(goal) + ' ' + sourcePill(advice) + ' ' + statusPill(advice) +
    '</strong><div class="record-snapshot">' + adviceMeta(advice) + (id ? '<span class="chip">编号 <b>' + esc(id) + '</b></span>' : '') + '</div>' +
    (body ? '<p style="margin-top:6px;color:inherit">' + esc(body) + '</p>' : '') +
    (meal ? '<p class="meta">餐食示例：' + esc(meal) + '</p>' : '') +
    '</div><div class="list-item-actions">' + actions + '</div></div>';
}

export function exerciseOptions(exercises, selected = '') {
  const list = (exercises || []).map(exerciseRef).filter((item) => item.id && item.enabled !== false);
  return list.map((item) => '<option value="' + esc(item.id) + '"' + (String(item.id) === String(selected) ? ' selected' : '') + '>' + esc(item.name) + '</option>').join('');
}

export function recordType(record) {
  const type = String(pick(record, 'type', 'recordType', 'kind') || '').toLowerCase();
  if (type.includes('train') || type.includes('workout')) return 'training';
  if (type.includes('meal') || type.includes('diet') || type.includes('nutrition')) return 'meal';
  if (type.includes('weight')) return 'weight';
  if (pick(record, 'requiredSets') !== undefined || pick(record, 'completedSets') !== undefined) return 'training';
  if (pick(record, 'mealTime') !== undefined || pick(record, 'text') !== undefined) return 'meal';
  if (pick(record, 'weightKg') !== undefined) return 'weight';
  return 'other';
}

export function recordTitle(record) {
  const type = recordType(record);
  if (type === 'training') return '训练记录 · ' + (pick(record, 'exercise', 'exerciseName', 'planId') || '计划');
  if (type === 'meal') return '餐食记录 · ' + (pick(record, 'mealTime') || '餐次');
  if (type === 'weight') return '体重记录';
  return '执行记录';
}

export function recordBody(record) {
  const type = recordType(record);
  if (type === 'training') {
    const req = pick(record, 'requiredSets', 'setsAtPublish', 'planSets');
    const done = pick(record, 'completedSets');
    const reps = pick(record, 'repsAtPublish', 'reps');
    const feeling = pick(record, 'feeling', 'note', 'comment');
    return '<div class="record-snapshot">' +
      (req !== undefined ? '<span class="chip">要求组数 <b>' + esc(req) + '</b></span>' : '') +
      (done !== undefined ? '<span class="chip">完成组数 <b>' + esc(done) + '</b></span>' : '') +
      (reps !== undefined ? '<span class="chip">次数 <b>' + esc(reps) + '</b></span>' : '') +
      (pick(record, 'planId') ? '<span class="chip">计划 <b>' + esc(pick(record, 'planId')) + '</b></span>' : '') +
      (pick(record, 'planSnapshot') ? '<span class="chip">当时内容 <b>' + esc(pick(record, 'planSnapshot')) + '</b></span>' : '') +
      '</div>' + (feeling ? '<p class="meta">感受：' + esc(feeling) + '</p>' : '');
  }
  if (type === 'meal') {
    return '<p class="meta">餐次：' + esc(pick(record, 'mealTime') || '—') + '</p><p>' + esc(pick(record, 'mealText', 'text', 'content') || '') + '</p>';
  }
  if (type === 'weight') {
    return '<div class="record-snapshot"><span class="chip">日期 <b>' + esc(fmtDate(pick(record, 'date', 'recordDate'))) +
      '</b></span><span class="chip">体重 <b>' + esc(pick(record, 'weightKg', 'weight') ?? '—') + ' kg</b></span></div>';
  }
  return '';
}

export function recordQuestionId(record) {
  return pick(record, 'questionId', 'question.id', 'id');
}

export function feedbackCard(item, { replyAction = false } = {}) {
  const question = pick(item, 'question', 'content', 'questionContent') || '';
  const questionTime = pick(item, 'questionTime', 'createdAt', 'time');
  const feedbackList = Array.isArray(item?.feedbacks) ? item.feedbacks : [];
  const lastFeedback = feedbackList.length ? feedbackList[feedbackList.length - 1] : null;
  const reply = (lastFeedback && lastFeedback.content) || pick(item, 'reply', 'replyContent', 'coachFeedback') || '';
  const replyTime = (lastFeedback && lastFeedback.createdAt) || pick(item, 'replyTime', 'repliedAt');
  const questionId = pick(item, 'questionId', 'question.id', 'id');
  const recordId = pick(item, 'recordId', 'record.id');
  return '<div class="list-item"><div class="list-item-main"><strong>' + esc(question || '（无提问内容）') + '</strong>' +
    '<div class="record-snapshot">' + (recordId ? '<span class="chip">记录 <b>' + esc(recordId) + '</b></span>' : '') +
    (questionTime ? '<span class="chip">提问时间 <b>' + esc(fmtDateTime(questionTime)) + '</b></span>' : '') + '</div>' +
    (reply ? '<p style="margin-top:6px">教练反馈：' + esc(reply) + '</p>' : '<p class="meta">教练尚未回复</p>') +
    (replyTime ? '<p class="meta">回复时间：' + esc(fmtDateTime(replyTime)) + '</p>' : '') +
    (replyAction && questionId ? '<form data-reply-id="' + esc(questionId) + '" class="inline-form" style="margin-top:8px">' +
      '<label class="field" style="flex:1"><span>回复内容</span><input name="content" placeholder="输入反馈内容" required /></label>' +
      '<button class="btn btn-sm btn-primary" type="submit">发送反馈</button></form>' : '') +
    '</div></div>';
}

export function survey(emptyText = '后端暂无记录。') {
  return emptyHtml('暂无数据', emptyText);
}
