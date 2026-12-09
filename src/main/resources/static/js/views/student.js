import {
  esc, pick, nameOf, idOf, itemsOf, fmtDate, fmtDateTime, fmtWeight, percent, num,
  statusOf, totalSets, extractList, isAiStub, sourceOf, todayISO,
} from '../format.js';
import {
  $, $$, pageHead, loadingHtml, errorHtml, emptyHtml, toast, busy, formValues, requireFields, noticeHtml,
} from '../ui.js';
import {
  planCard, bindPlanDetail, adviceCard, recordType, recordTitle, recordBody, feedbackCard, survey,
} from './shared.js';

function pageActions() {
  return '<a class="btn btn-sm btn-ghost" href="#/records">提交记录</a>' +
    '<a class="btn btn-sm btn-primary" href="#/feedback">向教练提问</a>';
}

export async function mountOverview(root, ctx) {
  root.innerHTML = pageHead('学员工作台', '查看教练已发布的内容，记录执行情况，并把问题反馈给负责教练。', pageActions()) + loadingHtml();
  const [plans, nutrition, records, progress] = await Promise.allSettled([
    ctx.api.get('/api/student/plans'),
    ctx.api.get('/api/student/nutrition'),
    ctx.api.get('/api/student/records'),
    ctx.api.get('/api/student/progress'),
  ]);
  const count = (result) => result.status === 'fulfilled' ? extractList(result.value).length : null;
  const rate = progress.status === 'fulfilled' ? percent(pick(progress.value, 'completionRate', 'rate', 'completionPercent')) : null;
  const planCount = count(plans);
  const nutritionCount = count(nutrition);
  const recordCount = count(records);
  const unavailable = [plans, nutrition, records, progress].filter((item) => item.status === 'rejected').length;

  root.innerHTML = pageHead('学员工作台', '查看教练已发布的内容，记录执行情况，并把问题反馈给负责教练。', pageActions()) +
    '<div class="card hero"><div class="hero-grid"><div><p class="eyebrow">MY COACHING</p><h2>' + esc(ctx.user.displayName || ctx.user.username || '学员') +
    '，今天也按计划前进。</h2><p>所有数字实时读取自后端；未发布内容不会出现在这里。</p></div>' +
    '<div class="stat-row"><div class="stat"><span class="stat-value">' + (planCount ?? '—') + '</span><span class="stat-label">已发布训练计划</span></div>' +
    '<div class="stat"><span class="stat-value">' + (nutritionCount ?? '—') + '</span><span class="stat-label">饮食建议</span></div>' +
    '<div class="stat"><span class="stat-value">' + (recordCount ?? '—') + '</span><span class="stat-label">执行记录</span></div>' +
    '<div class="stat"><span class="stat-value">' + (rate === null ? '—' : rate + '%') + '</span><span class="stat-label">训练完成率</span></div></div></div></div>' +
    (unavailable ? noticeHtml('warn', '有 ' + unavailable + ' 项数据未能从后端读取，相关数字以“—”显示。') : '') +
    '<div class="section-title"><h3>下一步</h3><span>入口随角色固定</span></div>' +
    '<div class="quick-grid">' +
    quick('#/plans', '训', '训练计划', '只看教练已发布版本，含日期、动作、组次与重量。') +
    quick('#/nutrition', '食', '饮食建议', '查看饮食目标、正文与餐食示例。') +
    quick('#/records', '记', '执行记录', '提交训练完成情况、餐食文字与体重。') +
    quick('#/feedback', '问', '沟通反馈', '针对自己的记录提问，查看教练回复。') +
    quick('#/progress', '进', '我的进度', '完成率、体重变化与历史周期。') +
    quick('#/profile', '档', '我的档案', '维护目标、经验、每周次数与器械。') +
    '</div>' +
    '<div class="grid-2" style="margin-top:16px">' +
    '<div class="card"><div class="card-head"><div><h3>你的指导闭环</h3><p>从档案到反馈的固定路径</p></div></div>' + flow() + '</div>' +
    '<div class="card"><div class="card-head"><div><h3>数据边界</h3><p>界面不代替服务端鉴权</p></div></div>' +
    '<ul class="login-points" style="color:var(--ink-2)"><li><span>1</span>你只能看到自己的计划、记录与反馈。</li>' +
    '<li><span>2</span>草稿对学员不可见，发布后才会出现在列表。</li>' +
    '<li><span>3</span>会话失效时，任何业务请求都会返回 401 并回到登录页。</li></ul></div></div>';
}

function quick(href, icon, title, desc) {
  return '<a class="quick-card" href="' + href + '"><span class="q-icon">' + esc(icon) + '</span><strong>' + esc(title) +
    '</strong><p>' + esc(desc) + '</p></a>';
}

function flow() {
  const steps = [
    ['完善档案', '目标 / 经验 / 次数 / 器械'],
    ['查看已发布计划', '训练与饮食分开'],
    ['提交执行记录', '训练、餐食、体重'],
    ['提问并获得反馈', '围绕具体记录'],
    ['查看进度', '完成率与体重趋势'],
  ];
  return '<div class="flow">' + steps.map(([title, desc], index) =>
    '<div class="flow-step' + (index === 0 ? ' done' : '') + '"><span class="flow-dot">' + (index + 1) + '</span><div><strong>' +
    esc(title) + '</strong><small>' + esc(desc) + '</small></div></div>').join('') + '</div>';
}

export async function mountProfile(root, ctx) {
  root.innerHTML = pageHead('我的档案', '档案四项字段用于教练编排与 AI 草稿输入，保存后负责教练可见。') + loadingHtml();
  let profile = null;
  let loadError = null;
  try {
    const payload = await ctx.api.get('/api/profile/me');
    profile = payload?.profile || payload?.data || payload;
  } catch (error) {
    if (error.status !== 404) loadError = error;
  }
  let coachHtml = '';
  try {
    const payload = await ctx.api.get('/api/relationships/student/me/coach');
    const coach = payload?.coach || payload?.data || payload;
    if (coach && (coach.displayName || coach.name || coach.username)) {
      coachHtml = '<div class="card"><div class="card-head"><div><h3>我的负责教练</h3><p>关系由管理员或已确认流程建立</p></div></div>' +
        '<dl class="kv"><dt>教练</dt><dd>' + esc(nameOf(coach)) + '</dd>' +
        (pick(coach, 'bio', 'introduction') ? '<dt>简介</dt><dd>' + esc(pick(coach, 'bio', 'introduction')) + '</dd>' : '') +
        (pick(coach, 'status') ? '<dt>关系状态</dt><dd>' + esc(pick(coach, 'status')) + '</dd>' : '') + '</dl></div>';
    }
  } catch (error) {
    if (error.status !== 404) coachHtml = noticeHtml('warn', '负责教练信息读取失败：' + error.message);
  }
  if (loadError) {
    root.innerHTML = pageHead('我的档案', '档案四项字段用于教练编排与 AI 草稿输入。') + errorHtml(loadError);
    bindRetry(root, ctx.reload);
    return;
  }

  const value = (key) => esc(pick(profile, key) ?? '');
  root.innerHTML = pageHead('我的档案', '档案四项字段用于教练编排与 AI 草稿输入，保存后负责教练可见。') +
    (profile ? '' : noticeHtml('info', '后端尚未返回你的档案，请填写四项字段后保存。')) +
    '<div class="grid-2"><form id="profile-form" class="card">' +
    '<div class="card-head"><div><h3>训练条件与目标</h3><p>四项均为必填，缺一不可保存</p></div></div>' +
    '<label class="field"><span>训练目标</span><input name="goal" value="' + value('goal') + '" placeholder="例如：增肌" required /></label>' +
    '<label class="field"><span>训练经验</span><input name="experience" value="' + value('experience') + '" placeholder="例如：初级" required /></label>' +
    '<label class="field"><span>每周可训练次数</span><input name="sessionsPerWeek" type="number" min="1" max="7" value="' +
      esc(pick(profile, 'sessionsPerWeek') ?? '') + '" placeholder="例如：3" required /></label>' +
    '<label class="field"><span>可用器械</span><input name="equipment" value="' + value('equipment') + '" placeholder="例如：哑铃" required /></label>' +
    '<button id="profile-submit" class="btn btn-primary" type="submit">保存档案</button>' +
    '<p class="hint">保存成功后，重新读取会显示后端持久化的值；教练端读取同一数据源。</p></form>' +
    '<div class="stack">' + coachHtml + '<div class="card"><div class="card-head"><div><h3>权限说明</h3><p>前端只负责展示</p></div></div>' +
    '<p class="hint">档案只能由你本人修改。其他学员、无关系教练与管理员都无法通过服务端读取或修改你的档案。</p></div></div></div>';

  $('#profile-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = formValues(form);
    const missing = requireFields(values, [['goal', '训练目标'], ['experience', '训练经验'], ['sessionsPerWeek', '每周可训练次数'], ['equipment', '可用器械']]);
    if (missing.length) { toast('请填写：' + missing.join('、'), 'warn'); return; }
    const button = $('#profile-submit', root);
    busy(button, true);
    try {
      await ctx.api.put('/api/profile/me', { goal: values.goal, experience: values.experience, sessionsPerWeek: Number(values.sessionsPerWeek), equipment: values.equipment });
      toast('档案已保存');
      ctx.reload();
    } catch (error) {
      toast(error.message || '保存失败', 'error');
      busy(button, false);
    }
  });
}

export async function mountPlans(root, ctx) {
  root.innerHTML = pageHead('训练计划', '只展示教练已发布（published）的训练计划；草稿不会出现在学员端。') + loadingHtml();
  try {
    const payload = await ctx.api.get('/api/student/plans');
    const plans = extractList(payload);
    root.innerHTML = pageHead('训练计划', '只展示教练已发布（published）的训练计划；草稿不会出现在学员端。') +
      (plans.length ? '<div class="stack">' + plans.map((plan) => planCard(plan)).join('') + '</div>'
        : emptyHtml('暂无已发布训练计划', '教练发布后将在这里显示。若刚发布，请稍后刷新。'));
    await bindPlanDetail(root, ctx.api);
  } catch (error) {
    root.innerHTML = pageHead('训练计划', '只展示教练已发布的训练计划。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

export async function mountNutrition(root, ctx) {
  root.innerHTML = pageHead('饮食建议', '只展示已发布的饮食目标、建议正文与餐食示例；不提供热量计算或食品数据库。') + loadingHtml();
  try {
    const payload = await ctx.api.get('/api/student/nutrition');
    const list = extractList(payload);
    root.innerHTML = pageHead('饮食建议', '只展示已发布的饮食目标、建议正文与餐食示例；不提供热量计算或食品数据库。') +
      (list.length ? '<div class="stack">' + list.map((advice) => adviceCard(advice)).join('') + '</div>'
        : emptyHtml('暂无已发布饮食建议', '教练确认发布后将在这里显示。'));
  } catch (error) {
    root.innerHTML = pageHead('饮食建议', '只展示已发布的饮食建议。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

export async function mountRecords(root, ctx) {
  root.innerHTML = pageHead('执行记录', '训练、餐食与体重三类记录均提交到后端；列表展示服务端返回的真实记录。') + loadingHtml();
  const [plansResult, nutritionResult, recordsResult] = await Promise.allSettled([
    ctx.api.get('/api/student/plans'),
    ctx.api.get('/api/student/nutrition'),
    ctx.api.get('/api/student/records'),
  ]);
  const plans = plansResult.status === 'fulfilled' ? extractList(plansResult.value) : [];
  const advices = nutritionResult.status === 'fulfilled' ? extractList(nutritionResult.value) : [];
  const records = recordsResult.status === 'fulfilled' ? extractList(recordsResult.value) : [];
  const recordError = recordsResult.status === 'rejected' ? recordsResult.reason : null;

  const planOptions = plans.map((plan) => {
    const id = idOf(plan, 'planId');
    const label = (pick(plan, 'title', 'name') || '训练计划') + ' · ' + fmtDate(pick(plan, 'trainingDate', 'date')) + ' · ' + totalSets(itemsOf(plan)) + ' 组';
    return '<option value="' + esc(id) + '" data-sets="' + esc(totalSets(itemsOf(plan))) + '">' + esc(label) + '</option>';
  }).join('');
  const adviceOptions = advices.map((advice) => {
    const id = idOf(advice, 'adviceId');
    return '<option value="' + esc(id) + '">' + esc(pick(advice, 'goal', 'title') || ('饮食建议 #' + id)) + '</option>';
  }).join('');

  root.innerHTML = pageHead('执行记录', '训练、餐食与体重三类记录均提交到后端；列表展示服务端返回的真实记录。') +
    '<div class="grid-3">' +
    '<form id="training-record-form" class="card"><div class="card-head"><div><h3>训练完成情况</h3><p>必须关联已发布计划</p></div></div>' +
    '<label class="field"><span>关联训练计划</span><select name="planId" required>' + (planOptions ? '<option value="">请选择</option>' + planOptions : '<option value="">暂无已发布计划</option>') + '</select></label>' +
    '<label class="field"><span>要求组数（来自所选计划）</span><input name="requiredSets" type="number" readonly value="" /></label>' +
    '<label class="field"><span>完成组数</span><input name="completedSets" type="number" min="0" required placeholder="例如：2" /></label>' +
    '<label class="field"><span>感受</span><textarea name="feeling" placeholder="例如：偏累"></textarea></label>' +
    '<button class="btn btn-primary" type="submit"' + (plans.length ? '' : ' disabled') + '>提交训练记录</button></form>' +
    '<form id="meal-record-form" class="card"><div class="card-head"><div><h3>餐食文字记录</h3><p>只收文字，不包含照片或热量</p></div></div>' +
    '<label class="field"><span>关联饮食建议</span><select name="adviceId" required>' + (adviceOptions ? '<option value="">请选择</option>' + adviceOptions : '<option value="">暂无已发布建议</option>') + '</select></label>' +
    '<label class="field"><span>餐次</span><select name="mealTime"><option>早餐</option><option>午餐</option><option>晚餐</option><option>加餐</option></select></label>' +
    '<label class="field"><span>餐食文字</span><textarea name="text" required placeholder="例如：鸡胸肉、米饭、青菜"></textarea></label>' +
    '<button class="btn btn-primary" type="submit"' + (advices.length ? '' : ' disabled') + '>提交餐食记录</button></form>' +
    '<form id="weight-record-form" class="card"><div class="card-head"><div><h3>体重记录</h3><p>按日期保存，单位 kg</p></div></div>' +
    '<label class="field"><span>日期</span><input name="date" type="date" value="' + todayISO() + '" required /></label>' +
    '<label class="field"><span>体重（kg）</span><input name="weightKg" type="number" step="0.1" min="1" required placeholder="例如：62.5" /></label>' +
    '<button class="btn btn-primary" type="submit">提交体重记录</button></form></div>' +
    '<div class="section-title"><h3>我的记录</h3><span>来自 /api/student/records</span></div>' +
    '<div id="record-list">' + (recordError ? errorHtml(recordError) : renderRecords(records)) + '</div>';

  $('#training-record-form select', root).addEventListener('change', (event) => {
    const option = event.target.selectedOptions[0];
    const required = $('input[name="requiredSets"]', root);
    required.value = option?.dataset?.sets || '';
  });
  bindRecordForms(root, ctx);
  if (recordError) bindRetry(root, ctx.reload);
}

function renderRecords(records) {
  if (!records.length) return emptyHtml('暂无执行记录', '提交后记录会真实写入后端，并在此显示。');
  return '<div class="stack">' + records.map((record) =>
    '<div class="list-item"><div class="list-item-main"><strong>' + esc(recordTitle(record)) + '</strong>' +
    recordBody(record) + '<p class="meta">记录时间：' + esc(fmtDateTime(pick(record, 'createdAt', 'time', 'date'))) + '</p>' +
    '</div></div>').join('') + '</div>';
}

function bindRecordForms(root, ctx) {
  const trainingForm = $('#training-record-form', root);
  trainingForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(trainingForm);
    if (!values.planId) { toast('请选择关联训练计划', 'warn'); return; }
    if (values.completedSets === '') { toast('请填写完成组数', 'warn'); return; }
    const button = trainingForm.querySelector('button[type="submit"]');
    busy(button, true);
    try {
      await ctx.api.post('/api/student/records/training', {
        planId: values.planId,
        completedSets: Number(values.completedSets),
        feeling: values.feeling,
      });
      toast('训练记录已提交');
      ctx.reload();
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });

  const mealForm = $('#meal-record-form', root);
  mealForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(mealForm);
    if (!values.adviceId || !values.text) { toast('请选择饮食建议并填写餐食文字', 'warn'); return; }
    const button = mealForm.querySelector('button[type="submit"]');
    busy(button, true);
    try {
      await ctx.api.post('/api/student/records/meal', { adviceId: values.adviceId, mealTime: values.mealTime, text: values.text });
      toast('餐食记录已提交');
      ctx.reload();
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });

  const weightForm = $('#weight-record-form', root);
  weightForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(weightForm);
    if (!values.date || values.weightKg === '') { toast('请填写日期和体重', 'warn'); return; }
    const button = weightForm.querySelector('button[type="submit"]');
    busy(button, true);
    try {
      await ctx.api.post('/api/student/records/weight', { date: values.date, weightKg: Number(values.weightKg) });
      toast('体重记录已提交');
      ctx.reload();
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });
}

export async function mountFeedback(root, ctx) {
  root.innerHTML = pageHead('沟通反馈', '提问必须关联自己的一条执行记录；教练回复会显示在同一段交流中。') + loadingHtml();
  const [historyResult, recordsResult] = await Promise.allSettled([
    ctx.api.get('/api/student/feedback/history'),
    ctx.api.get('/api/student/records'),
  ]);
  const history = historyResult.status === 'fulfilled' ? extractList(historyResult.value) : [];
  const records = recordsResult.status === 'fulfilled' ? extractList(recordsResult.value) : [];
  const historyError = historyResult.status === 'rejected' ? historyResult.reason : null;
  const recordOptions = records.map((record) => {
    const id = idOf(record, 'recordId');
    return '<option value="' + esc(id) + '">' + esc(recordTitle(record)) + ' · ' + esc(id) + '</option>';
  }).join('');

  root.innerHTML = pageHead('沟通反馈', '提问必须关联自己的一条执行记录；教练回复会显示在同一段交流中。') +
    '<div class="grid-2"><form id="ask-form" class="card"><div class="card-head"><div><h3>针对记录提问</h3><p>教练会在同一记录下回复</p></div></div>' +
    '<label class="field"><span>选择执行记录</span><select name="recordId" required>' + (recordOptions ? '<option value="">请选择</option>' + recordOptions : '<option value="">暂无执行记录</option>') + '</select></label>' +
    '<label class="field"><span>问题内容</span><textarea name="content" required placeholder="例如：第三组没完成，需要补练吗？"></textarea></label>' +
    '<button class="btn btn-primary" type="submit"' + (records.length ? '' : ' disabled') + '>提交问题</button>' +
    '<p class="hint">空白内容会被服务端拒绝；指导关系结束后只能查看历史。</p></form>' +
    '<div class="card"><div class="card-head"><div><h3>交流说明</h3><p>不是即时聊天</p></div></div>' +
    '<p class="hint">每条交流围绕一条训练或餐食记录展开；反馈不改变已发布计划与记录内容。管理员与非负责教练无权查看。</p>' +
    '<div class="record-snapshot" style="margin-top:12px"><span class="chip">学员提问</span><span class="chip">教练回复</span><span class="chip">历史可追溯</span></div></div></div>' +
    '<div class="section-title"><h3>历史交流</h3><span>来自 /api/student/feedback/history</span></div>' +
    '<div id="feedback-list">' + (historyError ? errorHtml(historyError) : (history.length ? '<div class="stack">' +
      history.map((item) => feedbackCard(item)).join('') + '</div>' : emptyHtml('暂无交流', '提交问题并收到教练回复后会在这里显示。'))) + '</div>';

  $('#ask-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    if (!values.recordId || !values.content) { toast('请选择记录并填写问题', 'warn'); return; }
    const button = event.currentTarget.querySelector('button[type="submit"]');
    busy(button, true);
    try {
      await ctx.api.post('/api/student/records/' + encodeURIComponent(values.recordId) + '/questions', { content: values.content });
      toast('问题已提交');
      ctx.reload();
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });
  if (historyError) bindRetry(root, ctx.reload);
}

export async function mountProgress(root, ctx) {
  root.innerHTML = pageHead('我的进度', '完成率与体重变化由后端聚合；数据不足时不会用 0 代替。') + loadingHtml();
  let plans = [];
  try {
    const payload = await ctx.api.get('/api/student/plans');
    plans = extractList(payload);
  } catch { /* 计划列表失败不影响进度读取 */ }
  const planOptions = plans.map((plan) => {
    const id = idOf(plan, 'planId');
    return '<option value="' + esc(id) + '">' + esc(pick(plan, 'title', 'name') || '训练计划') + ' · ' + esc(fmtDate(pick(plan, 'trainingDate', 'date'))) + '</option>';
  }).join('');

  root.innerHTML = pageHead('我的进度', '完成率与体重变化由后端聚合；数据不足时不会用 0 代替。') +
    '<div class="toolbar" style="margin-bottom:16px"><label class="field wide"><span>按计划查看（可选）</span>' +
    '<select id="progress-plan"><option value="">全部已发布计划</option>' + planOptions + '</select></label></div>' +
    '<div id="progress-body">' + loadingHtml('正在读取进度…') + '</div>';

  const load = async (planId) => {
    const body = $('#progress-body', root);
    body.innerHTML = loadingHtml('正在读取进度…');
    try {
      const payload = await ctx.api.get('/api/student/progress' + (planId ? '?planId=' + encodeURIComponent(planId) : ''));
      body.innerHTML = renderProgress(payload);
    } catch (error) {
      body.innerHTML = errorHtml(error);
      bindRetry(body, () => load(planId));
    }
  };
  $('#progress-plan', root).addEventListener('change', (event) => load(event.target.value));
  await load('');
}

export function renderProgress(payload) {
  const progress = payload?.progress || payload?.data || payload || {};
  const rate = percent(pick(progress, 'completionRate', 'rate', 'completionPercent'));
  const required = pick(progress, 'requiredSets', 'totalRequiredSets', 'plannedSets');
  const completed = pick(progress, 'completedSets', 'totalCompletedSets', 'finishedSets');
  const completionMessage = pick(progress, 'completionMessage');
  const weight = progress.weight && typeof progress.weight === 'object' ? progress.weight : {};
  const startWeight = pick(progress, 'weight.start', 'weightStart', 'startWeight');
  const endWeight = pick(progress, 'weight.end', 'weightEnd', 'endWeight');
  const change = pick(progress, 'weight.change', 'weightChange', 'change', 'weight.delta');
  const weightMessage = pick(progress, 'weight.message');
  const history = extractList(progress.history || progress.planHistory || progress.cycles || {});

  const rateHtml = rate === null
    ? '<div class="empty-state" style="padding:18px"><strong>' + esc(completionMessage || '暂无执行记录') +
      '</strong><p>完成率需有训练记录后由后端计算，未用 0 代替。</p></div>'
    : '<div class="stat"><span class="stat-value">' + rate + '%</span><span class="stat-label">训练完成率</span></div>' +
      '<div class="record-snapshot" style="margin-top:8px">' + (required !== undefined ? '<span class="chip">要求组数 <b>' + esc(required) + '</b></span>' : '') +
      (completed !== undefined ? '<span class="chip">完成组数 <b>' + esc(completed) + '</b></span>' : '') + '</div>';

  let weightHtml = '<div class="empty-state" style="padding:18px"><strong>' + esc(weightMessage || '数据不足') +
    '</strong><p>体重变化至少需要两条按日期排序的记录。</p></div>';
  if (startWeight !== undefined || endWeight !== undefined || change !== undefined) {
    weightHtml = '<div class="stat-row" style="margin-top:0"><div class="stat"><span class="stat-value">' + esc(fmtWeight(startWeight)) +
      '</span><span class="stat-label">起点体重</span></div><div class="stat"><span class="stat-value">' + esc(fmtWeight(endWeight)) +
      '</span><span class="stat-label">终点体重</span></div><div class="stat"><span class="stat-value">' +
      (change === undefined || change === null ? '—' : (Number(change) > 0 ? '+' : '') + esc(change) + ' kg') +
      '</span><span class="stat-label">体重变化</span></div></div>';
  }

  return '<div class="grid-2"><div class="card"><div class="card-head"><div><h3>训练完成率</h3><p>实际完成组数 ÷ 要求组数</p></div></div>' + rateHtml + '</div>' +
    '<div class="card"><div class="card-head"><div><h3>体重变化</h3><p>区间内按日期首末两条</p></div></div>' + weightHtml + '</div></div>' +
    '<div class="section-title"><h3>历史周期</h3><span>按当时发布版本展示</span></div>' +
    (history.length ? '<div class="stack">' + history.map((item) => renderHistory(item)).join('') + '</div>'
      : emptyHtml('暂无历史周期', '后端尚未返回按版本组织的历史数据。'));
}

function renderHistory(item) {
  const plan = item?.plan || item;
  const version = pick(plan, 'version');
  const date = pick(plan, 'trainingDate', 'date', 'periodDate');
  const records = extractList(item?.records || {});
  const questions = extractList(item?.questions || {});
  const items = itemsOf(plan);
  return '<div class="list-item"><div class="list-item-main"><strong>' + esc(pick(plan, 'title', 'name') || '历史训练计划') + ' ' +
    (version !== undefined ? '<span class="pill pill-neutral">第 ' + esc(version) + ' 版</span>' : '') + ' ' +
    (statusOf(plan) ? '<span class="pill pill-neutral">' + esc(statusOf(plan)) + '</span>' : '') + '</strong>' +
    '<div class="record-snapshot"><span class="chip">日期 <b>' + esc(fmtDate(date)) + '</b></span>' +
    (items.length ? '<span class="chip">动作 <b>' + esc(items.length) + '</b></span>' : '') + '</div>' +
    (items.length ? '<div class="record-snapshot">' + items.map((entry) =>
      '<span class="chip">' + esc(pick(entry, 'exerciseName', 'exercise', 'name') || '动作') + ' · ' + esc(pick(entry, 'sets')) +
      ' 组 × ' + esc(pick(entry, 'reps')) + (pick(entry, 'weightKg') !== undefined ? ' · ' + esc(pick(entry, 'weightKg')) + 'kg' : '') + '</span>').join(' ') + '</div>' : '') +
    (records.length ? '<div class="record-snapshot">' + records.map((record) =>
      '<span class="chip">' + esc(recordTitle(record)) + ' · ' + esc(pick(record, 'planSnapshot', 'mealText', 'weightKg') ?? '') + '</span>').join(' ') + '</div>' : '') +
    (questions.length ? '<div style="margin-top:6px">' + questions.map((question) => {
      const feedbacks = Array.isArray(question.feedbacks) ? question.feedbacks : [];
      return '<p class="meta">问：' + esc(pick(question, 'content') || '') +
        (feedbacks.length ? ' ｜ 答：' + esc(feedbacks[feedbacks.length - 1].content || '') : '') + '</p>';
    }).join('') + '</div>' : '') +
    '</div></div>';
}

export function bindRetry(root, reload) {
  root.querySelectorAll('[data-action="retry"]').forEach((button) => button.addEventListener('click', () => reload()));
}