import {
  esc, pick, nameOf, idOf, itemsOf, fmtDate, fmtDateTime, num, percent, totalSets,
  extractList, statusOf, sourceOf, isAiStub, sourceLabel, todayISO, unwrap, exerciseRef,
} from '../format.js';
import {
  $, $$, pageHead, loadingHtml, errorHtml, emptyHtml, toast, busy, formValues, noticeHtml,
} from '../ui.js';
import {
  loadStudents, studentPicker, studentEmpty, planCard, bindPlanDetail, sourcePill, statusPill, itemsTable,
  adviceCard, exerciseOptions, recordTitle, recordBody, feedbackCard, survey,
} from './shared.js';
import { renderProgress, bindRetry } from './student.js';

function quick(href, icon, title, desc) {
  return '<a class="quick-card" href="' + href + '"><span class="q-icon">' + esc(icon) + '</span><strong>' + esc(title) +
    '</strong><p>' + esc(desc) + '</p></a>';
}

export async function mountOverview(root, ctx) {
  root.innerHTML = pageHead('教练工作台', '查看负责学员，编排并发布训练与饮食，依据记录给出反馈。', '<a class="btn btn-sm btn-primary" href="#/workout">新建训练计划</a>') + loadingHtml();
  const [studentsResult, exercisesResult] = await Promise.allSettled([
    loadStudents(ctx.api),
    ctx.api.get('/api/catalog/exercises'),
  ]);
  const students = studentsResult.status === 'fulfilled' ? studentsResult.value : [];
  const exercises = exercisesResult.status === 'fulfilled' ? extractList(exercisesResult.value) : [];
  const errors = [studentsResult, exercisesResult].filter((item) => item.status === 'rejected');

  root.innerHTML = pageHead('教练工作台', '查看负责学员，编排并发布训练与饮食，依据记录给出反馈。', '<a class="btn btn-sm btn-primary" href="#/workout">新建训练计划</a>') +
    '<div class="card hero"><div class="hero-grid"><div><p class="eyebrow">COACH CONSOLE</p><h2>' + esc(ctx.user.displayName || ctx.user.username || '教练') +
    '，先看数据，再做决定。</h2><p>AI 只生成草稿；确认与发布必须由你完成，学员只能看到已发布版本。</p></div>' +
    '<div class="stat-row"><div class="stat"><span class="stat-value">' + students.length + '</span><span class="stat-label">负责学员</span></div>' +
    '<div class="stat"><span class="stat-value">' + exercises.length + '</span><span class="stat-label">可用公共动作</span></div>' +
    '<div class="stat"><span class="stat-value">2</span><span class="stat-label">AI 草稿类型</span></div></div></div></div>' +
    (errors.length ? noticeHtml('warn', '部分数据未能从后端读取：' + errors.map((item) => item.reason.message).join('；')) : '') +
    studentEmpty(students) +
    '<div class="section-title"><h3>指导闭环</h3><span>九模块只围绕这一条流程</span></div>' +
    '<div class="quick-grid">' +
    quick('#/students', '学', '我的学员', '查看负责学员档案、结束指导关系。') +
    quick('#/workout', '编', '训练编排', '人工填写五字段，保存草稿后确认发布。') +
    quick('#/aiWorkout', '✦', 'AI 训练草稿', '模拟生成显式标识，转为人工后才可发布。') +
    quick('#/nutrition', '食', '饮食建议', '人工或 AI 草稿，确认后发布给学员。') +
    quick('#/records', '记', '学员记录', '训练、餐食、体重三类记录。') +
    quick('#/feedback', '复', '沟通反馈', '围绕记录回复学员提问。') +
    quick('#/progress', '进', '进度查看', '完成率、体重变化与历史。') +
    '</div>' +
    '<div class="grid-2" style="margin-top:16px"><div class="card"><div class="card-head"><div><h3>发布规则</h3><p>任何“生成成功”都不等于发布成功</p></div></div>' +
    '<div class="flow"><div class="flow-step done"><span class="flow-dot">1</span><div><strong>草稿</strong><small>人工填写或 AI 生成，学员不可见</small></div></div>' +
    '<div class="flow-step"><span class="flow-dot">2</span><div><strong>教练确认</strong><small>检查日期、动作、组次、重量与内容完整性</small></div></div>' +
    '<div class="flow-step"><span class="flow-dot">3</span><div><strong>发布</strong><small>服务端记录确认人与时间，生成不可变版本</small></div></div>' +
    '<div class="flow-step"><span class="flow-dot">4</span><div><strong>学员执行</strong><small>只能针对已发布版本提交记录</small></div></div></div></div>' +
    '<div class="card"><div class="card-head"><div><h3>AI 模拟说明</h3><p>当前不冒充真实模型调用</p></div></div>' +
    '<p class="hint">带 <span class="pill pill-ai">AI 模拟数据</span> 标识的草稿来自后端替身返回，不代表真实模型生成；它不能直接发布，必须先“转为人工编辑”。</p>' +
    '<p class="hint">如后端返回 504 / AI_UNAVAILABLE，界面会显示失败并提供人工编写入口，不会伪造成功。</p></div></div>';
}

export async function mountStudents(root, ctx) {
  root.innerHTML = pageHead('我的学员', '仅展示与当前教练存在生效关系的学员；档案读取仍由服务端判定。') + loadingHtml();
  try {
    const students = await loadStudents(ctx.api);
    let coachProfile = null;
    try { coachProfile = await ctx.api.get('/api/coach/profile/me'); } catch { /* 资料未创建时允许为空 */ }
    const rows = students.map((student) => {
      const raw = student.raw || {};
      const relationId = pick(raw, 'relationshipId', 'relationId');
      const relationStatus = pick(raw, 'status', 'relationStatus');
      return '<tr><td><strong>' + esc(student.name) + '</strong><br><span class="meta">' + esc(student.id) + '</span></td>' +
        '<td>' + (relationStatus ? statusPill({ status: relationStatus }) : '<span class="pill pill-green">生效</span>') + '</td>' +
        '<td class="actions"><button class="btn btn-sm btn-ghost" data-action="view-profile" data-id="' + esc(student.id) + '">查看档案</button>' +
        (relationId ? '<button class="btn btn-sm btn-ghost" data-action="end-relation" data-id="' + esc(relationId) + '">结束指导</button>' : '') +
        '</td></tr>';
    }).join('');
    root.innerHTML = pageHead('我的学员', '仅展示与当前教练存在生效关系的学员；档案读取仍由服务端判定。') +
      studentEmpty(students) +
      '<div class="card flush"><div class="table-wrap"><table><thead><tr><th>学员</th><th>关系状态</th><th>操作</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="empty-cell">后端未返回负责学员</td></tr>') + '</tbody></table></div></div>' +
      '<div id="student-profile-panel" style="margin-top:16px"></div>' +
      '<div class="grid-2" style="margin-top:16px">' +
      '<form id="coach-profile-form" class="card"><div class="card-head"><div><h3>教练资料</h3><p>显示名与简介</p></div></div>' +
      '<label class="field"><span>显示名</span><input name="displayName" value="' + esc(pick(coachProfile, 'displayName', 'name') || pick(ctx.user, 'displayName', 'name') || '') + '" required /></label>' +
      '<label class="field"><span>简介</span><textarea name="bio" placeholder="简短介绍你的指导方向">' + esc(pick(coachProfile, 'bio') || '') + '</textarea></label>' +
      '<button class="btn btn-primary" type="submit">保存教练资料</button></form>' +
      '<div class="stack"><div class="card"><div class="card-head"><div><h3>结束指导关系</h3><p>当前契约列表未返回关系编号</p></div></div>' +
      '<form id="end-relationship-form" class="inline-form"><label class="field" style="flex:1"><span>关系编号</span><input name="relationshipId" placeholder="例如 REL-001" required /></label>' +
      '<button class="btn btn-sm btn-danger" type="submit">结束关系</button></form>' +
      '<p class="hint">关系编号由管理员建立关系时的响应提供。结束关系不删除历史；服务端会再次校验该关系是否属于你。</p></div>' +
      '<div class="card"><div class="card-head"><div><h3>关系边界</h3><p>结束关系不删除历史</p></div></div>' +
      '<p class="hint">结束指导后，学员不再出现在生效列表，也不能新建该学员的计划；历史计划、记录与反馈仍可按权限查询。</p></div></div></div>';

    root.querySelectorAll('[data-action="view-profile"]').forEach((button) => {
      button.addEventListener('click', async () => {
        const panel = $('#student-profile-panel', root);
        panel.innerHTML = loadingHtml('正在读取学员档案…');
        try {
          const payload = await ctx.api.get('/api/profile/students/' + encodeURIComponent(button.dataset.id));
          const profile = payload?.profile || payload?.data || payload;
          panel.innerHTML = '<div class="card"><div class="card-head"><div><h3>学员档案 · ' + esc(button.dataset.id) + '</h3><p>来自后端</p></div><button class="btn btn-sm btn-ghost" data-action="close-panel">关闭</button></div>' +
            '<dl class="kv"><dt>训练目标</dt><dd>' + esc(pick(profile, 'goal') ?? '后端未返回') + '</dd>' +
            '<dt>训练经验</dt><dd>' + esc(pick(profile, 'experience') ?? '后端未返回') + '</dd>' +
            '<dt>每周次数</dt><dd>' + esc(pick(profile, 'sessionsPerWeek') ?? '后端未返回') + '</dd>' +
            '<dt>可用器械</dt><dd>' + esc(pick(profile, 'equipment') ?? '后端未返回') + '</dd></dl></div>';
          panel.querySelector('[data-action="close-panel"]').addEventListener('click', () => { panel.innerHTML = ''; });
        } catch (error) {
          panel.innerHTML = errorHtml(error, '');
        }
      });
    });
    $('#end-relationship-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const id = formValues(event.currentTarget).relationshipId;
      if (!id) { toast('请输入关系编号', 'warn'); return; }
      if (!window.confirm('确认结束关系 ' + id + '？历史数据会保留，但不能再新建计划。')) return;
      const button = event.currentTarget.querySelector('button[type="submit"]');
      busy(button, true);
      try {
        await ctx.api.post('/api/relationships/' + encodeURIComponent(id) + '/end');
        toast('指导关系已结束');
        ctx.reload();
      } catch (error) { toast(error.message, 'error'); busy(button, false); }
    });

    root.querySelectorAll('[data-action="end-relation"]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (!window.confirm('确认结束这条指导关系？历史数据会保留，但不能再新建计划。')) return;
        try {
          await ctx.api.post('/api/relationships/' + encodeURIComponent(button.dataset.id) + '/end');
          toast('指导关系已结束');
          ctx.reload();
        } catch (error) { toast(error.message, 'error'); }
      });
    });
    $('#coach-profile-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      if (!values.displayName) { toast('请填写显示名', 'warn'); return; }
      const button = event.currentTarget.querySelector('button[type="submit"]');
      busy(button, true);
      try {
        await ctx.api.put('/api/coach/profile', { displayName: values.displayName, bio: values.bio });
        toast('教练资料已保存');
        busy(button, false);
      } catch (error) { toast(error.message, 'error'); busy(button, false); }
    });
  } catch (error) {
    root.innerHTML = pageHead('我的学员', '仅展示负责学员。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

function itemRow(exercises, item = {}, index = 0) {
  const exerciseId = pick(item, 'exerciseId', 'exercise.id', 'exercise') || '';
  const sets = pick(item, 'sets', 'requiredSets') ?? '';
  const reps = pick(item, 'reps', 'repetitions') ?? '';
  const weight = pick(item, 'weightKg', 'weight') ?? '';
  return '<div class="item-row" data-item-row><label class="field"><span>动作</span><select data-field="exerciseId" required>' +
    '<option value="">请选择动作</option>' + exerciseOptions(exercises, exerciseId) + '</select></label>' +
    '<label class="field"><span>组数</span><input data-field="sets" type="number" min="1" value="' + esc(sets) + '" required /></label>' +
    '<label class="field"><span>次数</span><input data-field="reps" type="number" min="1" value="' + esc(reps) + '" required /></label>' +
    '<label class="field"><span>重量 kg</span><input data-field="weightKg" type="number" min="0" step="0.5" value="' + esc(weight) + '" /></label>' +
    '<button class="icon-btn" type="button" data-action="remove-item" aria-label="删除动作">×</button></div>';
}

function readItems(root) {
  return $$('[data-item-row]', root).map((row) => ({
    exerciseId: row.querySelector('[data-field="exerciseId"]').value,
    sets: Number(row.querySelector('[data-field="sets"]').value),
    reps: Number(row.querySelector('[data-field="reps"]').value),
    weightKg: Number(row.querySelector('[data-field="weightKg"]').value || 0),
  })).filter((item) => item.exerciseId);
}

function validateItems(items) {
  if (!items.length) return '至少需要一个动作条目';
  for (const item of items) {
    if (!item.exerciseId) return '请选择动作';
    if (!Number.isFinite(item.sets) || item.sets <= 0) return '组数必须大于 0';
    if (!Number.isFinite(item.reps) || item.reps <= 0) return '次数必须大于 0';
  }
  return '';
}

function draftOf(payload) {
  const candidate = unwrap(payload, ['plan', 'draft', 'data', 'result']);
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) return candidate;
  return payload && typeof payload === 'object' ? payload : null;
}

function draftPanel(draft, { publishAction = true } = {}) {
  const id = idOf(draft, 'planId');
  const stub = isAiStub(draft);
  return '<div class="card" id="draft-panel"><div class="card-head"><div><h3>当前草稿</h3><p>' +
    (id ? '编号 ' + esc(id) : '后端未返回草稿编号') + '</p></div><div class="btn-row">' + sourcePill(draft) + statusPill(draft) + '</div></div>' +
    (stub ? '<div class="draft-banner"><strong>AI 模拟数据</strong><span>此草稿来自后端替身，不可直接发布。请先转为人工编辑，检查内容后再发布。</span></div>' : '') +
    itemsTable(draft) +
    '<div class="btn-row" style="margin-top:14px">' +
    (id ? '<button class="btn btn-sm btn-ghost" data-action="save-draft">保存修改</button>' : '') +
    (stub && id ? '<button class="btn btn-sm btn-lime" data-action="adopt-manual">转为人工编辑</button>' : '') +
    (publishAction && id ? '<button class="btn btn-sm btn-primary" data-action="publish-draft"' + (stub ? ' disabled title="AI 模拟草稿不可直接发布"' : '') + '>确认并发布</button>' : '') +
    (id ? '<button class="btn btn-sm btn-danger" data-action="discard-draft">放弃草稿</button>' : '') +
    '</div>' + (stub ? '<p class="hint">“转为人工编辑”会调用 adopt-as-manual，由后端把来源标记为人工；之后仍由你确认发布。</p>' : '') + '</div>';
}

export async function mountWorkout(root, ctx) {
  root.innerHTML = pageHead('训练编排', '人工编排训练日期、动作、组数、次数与建议重量，保存草稿后确认发布。') + loadingHtml();
  const [studentsResult, exercisesResult] = await Promise.allSettled([
    loadStudents(ctx.api),
    ctx.api.get('/api/catalog/exercises'),
  ]);
  if (studentsResult.status === 'rejected' || exercisesResult.status === 'rejected') {
    const error = (studentsResult.reason || exercisesResult.reason);
    root.innerHTML = pageHead('训练编排', '人工编排并发布训练计划。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  const students = studentsResult.value;
  const exercises = extractList(exercisesResult.value);
  const exerciseList = exercises.map(exerciseRef).filter((item) => item.id && item.enabled !== false);

  root.innerHTML = pageHead('训练编排', '人工编排训练日期、动作、组数、次数与建议重量，保存草稿后确认发布。') +
    studentEmpty(students) +
    '<div class="grid-2"><form id="plan-form" class="card"><div class="card-head"><div><h3>新建训练计划</h3><p>先保存草稿，再确认发布</p></div></div>' +
    studentPicker(students) +
    '<label class="field"><span>训练日期</span><input name="trainingDate" type="date" value="' + todayISO() + '" required /></label>' +
    '<div class="section-title" style="margin:18px 0 8px"><h3 style="font-size:13px">动作条目</h3><button class="btn btn-sm btn-ghost" type="button" id="add-item">添加动作</button></div>' +
    '<div id="item-list">' + itemRow(exerciseList) + '</div>' +
    '<div class="btn-row" style="margin-top:14px"><button id="save-plan" class="btn btn-primary" type="submit">保存草稿</button></div>' +
    '<p class="hint">发布前服务端会校验日期、动作可用性与条目完整性；前端提示不能替代服务端校验。</p></form>' +
    '<div><div id="draft-slot"></div><div class="section-title"><h3>历史计划</h3><span id="history-hint">选择学员后读取</span></div>' +
    '<div id="plan-history">' + emptyHtml('尚未选择学员', '选择负责学员后读取其历史计划。') + '</div></div></div>';

  let currentDraft = null;

  const addItem = () => {
    $('#item-list', root).insertAdjacentHTML('beforeend', itemRow(exerciseList));
    bindRemove(root);
  };
  $('#add-item', root).addEventListener('click', addItem);
  bindRemove(root);
  function bindRemove(scope) {
    $$('[data-action="remove-item"]', scope).forEach((button) => {
      if (button.dataset.bound) return;
      button.dataset.bound = '1';
      button.addEventListener('click', () => {
        if ($$('[data-item-row]', root).length > 1) button.closest('[data-item-row]').remove();
        else toast('至少保留一个动作条目', 'warn');
      });
    });
  }

  const historyPlans = new Map();
  const loadHistory = async (studentId) => {
    const target = $('#plan-history', root);
    if (!studentId) { target.innerHTML = emptyHtml('尚未选择学员', '选择负责学员后读取其历史计划。'); return; }
    target.innerHTML = loadingHtml('正在读取历史计划…');
    try {
      const payload = await ctx.api.get('/api/coach/students/' + encodeURIComponent(studentId) + '/plans');
      const plans = extractList(payload);
      historyPlans.clear();
      plans.forEach((plan) => historyPlans.set(String(idOf(plan, 'planId')), plan));
      target.innerHTML = plans.length ? '<div class="stack">' + plans.map((plan) => {
        const id = idOf(plan, 'planId');
        const stub = isAiStub(plan);
        const draft = statusOf(plan) === 'draft';
        const actions = '<button class="btn btn-sm btn-ghost" data-action="load-plan" data-id="' + esc(id) + '">载入编辑</button>' +
          (draft ? '<button class="btn btn-sm btn-primary" data-action="history-publish" data-id="' + esc(id) + '"' + (stub ? ' disabled title="AI 模拟草稿不可直接发布"' : '') + '>发布</button>' : '');
        return planCard(plan, { extraActions: actions });
      }).join('') + '</div>' : emptyHtml('暂无历史计划', '该学员还没有训练计划。');
      target.querySelectorAll('[data-action="load-plan"]').forEach((button) => {
        button.addEventListener('click', () => {
          const plan = historyPlans.get(button.dataset.id);
          if (!plan) return;
          $('#plan-form select[name="studentId"], #plan-form #student-select', root).value = studentId;
          $('input[name="trainingDate"]', root).value = pick(plan, 'trainingDate', 'date') || '';
          const list = $('#item-list', root);
          list.innerHTML = itemsOf(plan).map((item) => itemRow(exerciseList, item)).join('') || itemRow(exerciseList);
          bindRemove(root);
          currentDraft = plan;
          $('#draft-slot', root).innerHTML = draftPanel(plan);
          bindDraftActions();
          toast('草稿已载入编辑区');
        });
      });
      target.querySelectorAll('[data-action="history-publish"]').forEach((button) => {
        button.addEventListener('click', async () => {
          try {
            await publishPlan(button.dataset.id, button);
          } catch (error) { toast(error.message, 'error'); }
        });
      });
      await bindPlanDetail(target, ctx.api);
    } catch (error) {
      target.innerHTML = errorHtml(error);
      bindRetry(target, () => loadHistory(studentId));
    }
  };

  const publishPlan = async (id, button) => {
    busy(button, true, '发布中…');
    try {
      const payload = await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/publish');
      const published = draftOf(payload) || { id, status: 'published' };
      toast('计划已发布');
      currentDraft = published;
      $('#draft-slot', root).innerHTML = draftPanel(published, { publishAction: false });
      const studentId = $('#student-select', root).value;
      await loadHistory(studentId);
    } catch (error) {
      toast(error.message, 'error');
      busy(button, false);
      throw error;
    }
  };

  const bindDraftActions = () => {
    const panel = $('#draft-slot', root);
    const save = panel.querySelector('[data-action="save-draft"]');
    save?.addEventListener('click', async () => {
      const id = idOf(currentDraft, 'planId');
      const items = readItems(root);
      const invalid = validateItems(items);
      if (invalid) { toast(invalid, 'warn'); return; }
      busy(save, true);
      try {
        const payload = await ctx.api.put('/api/coach/plans/' + encodeURIComponent(id), { items });
        currentDraft = draftOf(payload) || { ...currentDraft, ...{ items } };
        toast('草稿修改已保存');
        $('#draft-slot', root).innerHTML = draftPanel(currentDraft);
        bindDraftActions();
      } catch (error) { toast(error.message, 'error'); busy(save, false); }
    });
    panel.querySelector('[data-action="publish-draft"]')?.addEventListener('click', async (event) => {
      await publishPlan(idOf(currentDraft, 'planId'), event.currentTarget);
    });
    panel.querySelector('[data-action="discard-draft"]')?.addEventListener('click', async (event) => {
      if (!window.confirm('确认放弃这份草稿？')) return;
      const id = idOf(currentDraft, 'planId');
      busy(event.currentTarget, true);
      try {
        await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/discard');
        toast('草稿已放弃');
        currentDraft = null;
        $('#draft-slot', root).innerHTML = '';
        await loadHistory($('#student-select', root).value);
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
    panel.querySelector('[data-action="adopt-manual"]')?.addEventListener('click', async (event) => {
      const id = idOf(currentDraft, 'planId');
      busy(event.currentTarget, true);
      try {
        const payload = await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/adopt-as-manual');
        currentDraft = draftOf(payload) || { ...currentDraft, source: 'manual' };
        toast('已转为人工编辑，可继续修改后发布');
        $('#draft-slot', root).innerHTML = draftPanel(currentDraft);
        bindDraftActions();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
  };

  $('#student-select', root).addEventListener('change', (event) => loadHistory(event.target.value));
  $('#plan-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = $('#student-select', root).value;
    const date = $('input[name="trainingDate"]', root).value;
    const items = readItems(root);
    if (!studentId) { toast('请选择学员', 'warn'); return; }
    if (!date) { toast('请填写训练日期', 'warn'); return; }
    const invalid = validateItems(items);
    if (invalid) { toast(invalid, 'warn'); return; }
    const button = $('#save-plan', root);
    busy(button, true, '保存中…');
    try {
      const payload = await ctx.api.post('/api/coach/students/' + encodeURIComponent(studentId) + '/plans', { trainingDate: date, items });
      const draft = draftOf(payload);
      if (!draft || !idOf(draft, 'planId')) {
        toast('后端未返回草稿编号，无法继续发布', 'error');
        busy(button, false);
        return;
      }
      currentDraft = draft;
      $('#draft-slot', root).innerHTML = draftPanel(draft);
      bindDraftActions();
      toast('草稿已保存');
      await loadHistory(studentId);
      busy(button, false);
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });
}

export async function mountAiWorkout(root, ctx) {
  root.innerHTML = pageHead('AI 训练草稿', '后端替身生成训练计划草稿；结果显式标记为模拟数据，不能直接发布。') + loadingHtml();
  const [studentsResult, exercisesResult] = await Promise.allSettled([
    loadStudents(ctx.api),
    ctx.api.get('/api/catalog/exercises'),
  ]);
  if (studentsResult.status === 'rejected' || exercisesResult.status === 'rejected') {
    const error = studentsResult.reason || exercisesResult.reason;
    root.innerHTML = pageHead('AI 训练草稿', 'AI 草稿必须经教练确认后发布。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  const students = studentsResult.value;
  const exercises = extractList(exercisesResult.value).map(exerciseRef).filter((item) => item.id && item.enabled !== false);
  let draft = null;

  root.innerHTML = pageHead('AI 训练草稿', '后端替身生成训练计划草稿；结果显式标记为模拟数据，不能直接发布。') +
    studentEmpty(students) +
    '<div class="grid-2"><form id="ai-form" class="card"><div class="card-head"><div><h3>请求生成</h3><p>由后端发起；前端不接触模型密钥</p></div></div>' +
    studentPicker(students) +
    '<label class="field"><span>教练补充说明（可选）</span><textarea name="prompt" placeholder="例如：本周以基础力量为主，控制总训练量"></textarea></label>' +
    '<button id="ai-generate" class="btn btn-lime" type="submit">生成 AI 训练草稿</button>' +
    '<p class="hint">生成成功不代表发布成功。模拟返回会标注 <span class="pill pill-ai">AI 模拟数据</span>，并禁止直接发布。</p></form>' +
    '<div class="card"><div class="card-head"><div><h3>使用说明</h3><p>生成失败也不阻断人工路径</p></div></div>' +
    '<p class="hint">如果后端返回 504 或 AI_UNAVAILABLE，页面会显示失败原因，不会出现空计划或“生成成功”。</p>' +
    '<p class="hint">人工路径始终可用：前往 <a href="#/workout">训练编排</a> 直接填写五字段。</p>' +
    '<div class="record-snapshot" style="margin-top:12px"><span class="chip">后端发起</span><span class="chip">显式模拟标识</span><span class="chip">教练确认</span></div></div></div>' +
    '<div class="section-title"><h3>生成结果</h3><span>草稿仅在教练端可见</span></div><div id="ai-draft"></div>';

  const bindDraft = () => {
    const panel = $('#ai-draft', root);
    if (!draft) { panel.innerHTML = emptyHtml('尚未生成草稿', '选择学员并请求生成，或改用人工编排。'); return; }
    panel.innerHTML = draftPanel(draft);
    const save = panel.querySelector('[data-action="save-draft"]');
    save?.addEventListener('click', async () => {
      const id = idOf(draft, 'planId');
      const items = readItems(root);
      const invalid = validateItems(items);
      if (invalid) { toast(invalid, 'warn'); return; }
      busy(save, true);
      try {
        const payload = await ctx.api.put('/api/coach/plans/' + encodeURIComponent(id), { items });
        draft = draftOf(payload) || { ...draft, items };
        toast('草稿修改已保存');
        bindDraft();
      } catch (error) { toast(error.message, 'error'); busy(save, false); }
    });
    panel.querySelector('[data-action="adopt-manual"]')?.addEventListener('click', async (event) => {
      const id = idOf(draft, 'planId');
      busy(event.currentTarget, true);
      try {
        const payload = await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/adopt-as-manual');
        draft = draftOf(payload) || { ...draft, source: 'manual' };
        toast('已转为人工编辑，请检查后再发布');
        bindDraft();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
    panel.querySelector('[data-action="publish-draft"]')?.addEventListener('click', async (event) => {
      const id = idOf(draft, 'planId');
      busy(event.currentTarget, true, '发布中…');
      try {
        const payload = await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/publish');
        draft = draftOf(payload) || { ...draft, status: 'published' };
        toast('计划已发布，学员现在可见');
        bindDraft();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
    panel.querySelector('[data-action="discard-draft"]')?.addEventListener('click', async (event) => {
      if (!window.confirm('确认放弃这份 AI 草稿？')) return;
      const id = idOf(draft, 'planId');
      busy(event.currentTarget, true);
      try {
        await ctx.api.post('/api/coach/plans/' + encodeURIComponent(id) + '/discard');
        draft = null;
        toast('草稿已放弃');
        bindDraft();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
  };
  bindDraft();

  $('#ai-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = $('#student-select', root).value;
    if (!studentId) { toast('请选择学员', 'warn'); return; }
    const prompt = $('textarea[name="prompt"]', root).value.trim();
    const button = $('#ai-generate', root);
    busy(button, true, '生成中…');
    $('#ai-draft', root).innerHTML = loadingHtml('正在等待后端返回 AI 草稿…');
    try {
      const payload = await ctx.api.post('/api/coach/students/' + encodeURIComponent(studentId) + '/plans/ai-draft', prompt ? { prompt } : {});
      if (payload?.draftCreated === false) {
        draft = null;
        $('#ai-draft', root).innerHTML = noticeHtml('warn', '后端报告未创建草稿。可改用人工编排。') + '<a class="btn btn-sm btn-primary" href="#/workout">人工编写训练计划</a>';
      } else {
        draft = draftOf(payload);
        if (!draft || !idOf(draft, 'planId')) {
          draft = null;
          $('#ai-draft', root).innerHTML = errorHtml(new Error('后端未返回可用的草稿编号，不能视为生成成功。'), '');
        } else {
          bindDraft();
        }
      }
      busy(button, false);
    } catch (error) {
      draft = null;
      $('#ai-draft', root).innerHTML = '<div class="error-state"><strong>AI 生成失败</strong><span>' + esc(error.message) +
        '</span><br><a class="btn btn-sm btn-primary" href="#/workout" style="margin-top:10px">改为人工编写训练计划</a></div>';
      busy(button, false);
    }
  });
}

function advicePanel(draft) {
  const id = idOf(draft, 'adviceId');
  const stub = isAiStub(draft);
  const goal = pick(draft, 'goal', 'title') || '';
  const body = pick(draft, 'body', 'content', 'advice') || '';
  const meal = pick(draft, 'mealExample', 'meal', 'example') || '';
  return '<div class="card" id="advice-panel"><div class="card-head"><div><h3>当前饮食草稿</h3><p>' + (id ? '编号 ' + esc(id) : '后端未返回草稿编号') + '</p></div><div class="btn-row">' + sourcePill(draft) + statusPill(draft) + '</div></div>' +
    (stub ? '<div class="draft-banner"><strong>AI 模拟数据</strong><span>不可直接发布。请转为人工编辑并检查内容。</span></div>' : '') +
    '<label class="field"><span>饮食目标</span><input data-field="goal" value="' + esc(goal) + '" /></label>' +
    '<label class="field"><span>建议正文</span><textarea data-field="body">' + esc(body) + '</textarea></label>' +
    '<label class="field"><span>餐食示例</span><textarea data-field="mealExample">' + esc(meal) + '</textarea></label>' +
    '<div class="btn-row">' +
    (id ? '<button class="btn btn-sm btn-ghost" data-action="save-advice">保存修改</button>' : '') +
    (stub && id ? '<button class="btn btn-sm btn-lime" data-action="adopt-advice">转为人工编辑</button>' : '') +
    (id ? '<button class="btn btn-sm btn-primary" data-action="publish-advice"' + (stub ? ' disabled title="AI 模拟草稿不可直接发布"' : '') + '>确认并发布</button>' : '') +
    (id ? '<button class="btn btn-sm btn-danger" data-action="discard-advice">放弃草稿</button>' : '') +
    '</div></div>';
}

export async function mountNutrition(root, ctx) {
  root.innerHTML = pageHead('饮食建议', '人工填写或 AI 生成饮食草稿，确认后发布给负责学员。') + loadingHtml();
  let students = [];
  try { students = await loadStudents(ctx.api); }
  catch (error) {
    root.innerHTML = pageHead('饮食建议', '教练编写并发布饮食建议。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  let current = null;

  root.innerHTML = pageHead('饮食建议', '人工填写或 AI 生成饮食草稿，确认后发布给负责学员。') + studentEmpty(students) +
    '<div class="grid-2"><form id="nutrition-form" class="card"><div class="card-head"><div><h3>人工编写</h3><p>目标、正文与一条餐食示例</p></div></div>' +
    studentPicker(students) +
    '<label class="field"><span>饮食目标</span><input name="goal" placeholder="例如：每日蛋白质摄入充足" required /></label>' +
    '<label class="field"><span>建议正文</span><textarea name="body" placeholder="例如：三餐规律，训练后补充蛋白质" required></textarea></label>' +
    '<label class="field"><span>餐食示例</span><textarea name="mealExample" placeholder="例如：鸡胸肉 150g、米饭一碗、青菜"></textarea></label>' +
    '<button id="nutrition-save" class="btn btn-primary" type="submit">保存草稿</button></form>' +
    '<form id="nutrition-ai-form" class="card"><div class="card-head"><div><h3>AI 生成草稿</h3><p>显式标识，不可直接发布</p></div></div>' +
    studentPicker(students, '', { id: 'ai-student-select' }) +
    '<label class="field"><span>补充说明（可选）</span><textarea name="prompt" placeholder="例如：偏清淡、训练日增加蛋白质"></textarea></label>' +
    '<button id="nutrition-ai" class="btn btn-lime" type="submit">生成 AI 饮食草稿</button>' +
    '<p class="hint">后端不可用时会显示失败，不会伪造成功；人工表单始终可用。</p></form></div>' +
    '<div class="section-title"><h3>草稿处理</h3><span>学员不可见</span></div><div id="nutrition-draft"></div>' +
    '<div class="section-title"><h3>历史饮食建议</h3><span id="nutrition-history-hint">选择学员后读取</span></div><div id="nutrition-history"></div>';

  const bindAdvice = () => {
    const target = $('#nutrition-draft', root);
    if (!current) { target.innerHTML = emptyHtml('暂无待处理草稿', '保存草稿或生成 AI 草稿后会显示在这里。'); return; }
    target.innerHTML = advicePanel(current);
    const save = target.querySelector('[data-action="save-advice"]');
    save?.addEventListener('click', async () => {
      const id = idOf(current, 'adviceId');
      const values = {
        goal: $('[data-field="goal"]', target).value.trim(),
        body: $('[data-field="body"]', target).value.trim(),
        mealExample: $('[data-field="mealExample"]', target).value.trim(),
      };
      if (!values.goal || !values.body) { toast('饮食目标与正文不能为空', 'warn'); return; }
      busy(save, true);
      try {
        const payload = await ctx.api.put('/api/coach/nutrition/' + encodeURIComponent(id), values);
        current = unwrap(payload, ['advice', 'nutrition', 'draft', 'data']) || { ...current, ...values };
        toast('饮食草稿已保存');
        bindAdvice();
      } catch (error) { toast(error.message, 'error'); busy(save, false); }
    });
    target.querySelector('[data-action="adopt-advice"]')?.addEventListener('click', async (event) => {
      const id = idOf(current, 'adviceId');
      busy(event.currentTarget, true);
      try {
        const payload = await ctx.api.post('/api/coach/nutrition/' + encodeURIComponent(id) + '/adopt-as-manual');
        current = unwrap(payload, ['advice', 'nutrition', 'draft', 'data']) || { ...current, source: 'manual' };
        toast('已转为人工编辑');
        bindAdvice();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
    target.querySelector('[data-action="publish-advice"]')?.addEventListener('click', async (event) => {
      const id = idOf(current, 'adviceId');
      busy(event.currentTarget, true, '发布中…');
      try {
        const payload = await ctx.api.post('/api/coach/nutrition/' + encodeURIComponent(id) + '/publish');
        current = unwrap(payload, ['advice', 'nutrition', 'data']) || { ...current, status: 'published' };
        toast('饮食建议已发布，学员现在可见');
        bindAdvice();
        await loadHistory();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
    target.querySelector('[data-action="discard-advice"]')?.addEventListener('click', async (event) => {
      if (!window.confirm('确认放弃这份饮食草稿？')) return;
      const id = idOf(current, 'adviceId');
      busy(event.currentTarget, true);
      try {
        await ctx.api.post('/api/coach/nutrition/' + encodeURIComponent(id) + '/discard');
        current = null;
        toast('草稿已放弃');
        bindAdvice();
        await loadHistory();
      } catch (error) { toast(error.message, 'error'); busy(event.currentTarget, false); }
    });
  };

  const loadHistory = async () => {
    const studentId = $('#student-select', root).value;
    const target = $('#nutrition-history', root);
    if (!studentId) { target.innerHTML = emptyHtml('尚未选择学员', '选择负责学员后读取历史饮食建议。'); return; }
    target.innerHTML = loadingHtml('正在读取历史饮食建议…');
    try {
      const payload = await ctx.api.get('/api/coach/students/' + encodeURIComponent(studentId) + '/nutrition');
      const list = extractList(payload);
      target.innerHTML = list.length ? '<div class="stack">' + list.map((advice) => adviceCard(advice)).join('') + '</div>'
        : emptyHtml('暂无历史饮食建议', '该学员还没有饮食建议记录。');
    } catch (error) {
      target.innerHTML = errorHtml(error);
    }
  };

  $('#student-select', root).addEventListener('change', loadHistory);
  $('#nutrition-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = $('#student-select', root).value;
    const values = formValues(event.currentTarget);
    if (!studentId) { toast('请选择学员', 'warn'); return; }
    if (!values.goal || !values.body) { toast('饮食目标与建议正文不能为空', 'warn'); return; }
    const button = $('#nutrition-save', root);
    busy(button, true);
    try {
      const payload = await ctx.api.post('/api/coach/students/' + encodeURIComponent(studentId) + '/nutrition', {
        goal: values.goal, body: values.body, mealExample: values.mealExample,
      });
      current = unwrap(payload, ['advice', 'nutrition', 'draft', 'data']) || payload;
      if (!idOf(current, 'adviceId')) { toast('后端未返回草稿编号，无法发布', 'error'); busy(button, false); return; }
      toast('饮食草稿已保存');
      bindAdvice();
      await loadHistory();
      busy(button, false);
    } catch (error) { toast(error.message, 'error'); busy(button, false); }
  });

  $('#nutrition-ai-form', root).addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = $('#ai-student-select', root).value;
    const prompt = $('textarea[name="prompt"]', root).value.trim();
    if (!studentId) { toast('请选择学员', 'warn'); return; }
    const button = $('#nutrition-ai', root);
    busy(button, true, '生成中…');
    $('#nutrition-draft', root).innerHTML = loadingHtml('正在等待后端返回 AI 饮食草稿…');
    try {
      const payload = await ctx.api.post('/api/coach/students/' + encodeURIComponent(studentId) + '/nutrition/ai-draft', prompt ? { prompt } : {});
      const draft = unwrap(payload, ['advice', 'nutrition', 'draft', 'data']);
      if (!draft || !idOf(draft, 'adviceId')) {
        current = null;
        $('#nutrition-draft', root).innerHTML = errorHtml(new Error('后端未返回可用草稿编号，不能视为生成成功。'), '');
      } else {
        current = draft;
        bindAdvice();
      }
      busy(button, false);
    } catch (error) {
      current = null;
      $('#nutrition-draft', root).innerHTML = '<div class="error-state"><strong>AI 生成失败</strong><span>' + esc(error.message) +
        '</span><br><span class="hint">请改用左侧人工表单填写。</span></div>';
      busy(button, false);
    }
  });
  bindAdvice();
}

export async function mountRecords(root, ctx) {
  root.innerHTML = pageHead('学员记录', '查看负责学员的训练、餐食与体重记录；记录只读，教练不能代提交。') + loadingHtml();
  let students = [];
  try { students = await loadStudents(ctx.api); }
  catch (error) {
    root.innerHTML = pageHead('学员记录', '查看负责学员记录。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  root.innerHTML = pageHead('学员记录', '查看负责学员的训练、餐食与体重记录；记录只读，教练不能代提交。') +
    studentEmpty(students) +
    '<div class="toolbar" style="margin-bottom:16px">' + studentPicker(students, '', { id: 'records-student' }) + '</div>' +
    '<div id="coach-records">' + emptyHtml('尚未选择学员', '选择负责学员后读取三类记录。') + '</div>';

  const load = async (studentId) => {
    const target = $('#coach-records', root);
    if (!studentId) { target.innerHTML = emptyHtml('尚未选择学员', '选择负责学员后读取三类记录。'); return; }
    target.innerHTML = loadingHtml('正在读取学员记录…');
    try {
      const payload = await ctx.api.get('/api/coach/students/' + encodeURIComponent(studentId) + '/records');
      const records = extractList(payload);
      const grouped = { training: [], meal: [], weight: [], other: [] };
      records.forEach((record) => { grouped[recordTypeSafe(record)]?.push(record); });
      target.innerHTML = '<div class="grid-3">' + groupCard('训练记录', grouped.training) + groupCard('餐食记录', grouped.meal) + groupCard('体重记录', grouped.weight) + '</div>';
    } catch (error) {
      target.innerHTML = errorHtml(error);
    }
  };
  $('#records-student', root).addEventListener('change', (event) => load(event.target.value));
}

function recordTypeSafe(record) {
  const type = String(pick(record, 'type', 'recordType', 'kind') || '').toLowerCase();
  if (type.includes('train') || type.includes('workout')) return 'training';
  if (type.includes('meal') || type.includes('nutrition') || type.includes('diet')) return 'meal';
  if (type.includes('weight')) return 'weight';
  if (pick(record, 'requiredSets') !== undefined || pick(record, 'completedSets') !== undefined) return 'training';
  if (pick(record, 'mealTime') !== undefined) return 'meal';
  if (pick(record, 'weightKg') !== undefined) return 'weight';
  return 'other';
}

function groupCard(title, records) {
  return '<div class="card"><div class="card-head"><div><h3>' + esc(title) + '</h3><p>后端返回 ' + records.length + ' 条</p></div></div>' +
    (records.length ? '<div class="list">' + records.map((record) =>
      '<div class="list-item"><div class="list-item-main"><strong>' + esc(recordTitle(record)) + '</strong>' + recordBody(record) +
      '<p class="meta">' + esc(fmtDateTime(pick(record, 'createdAt', 'time', 'date'))) + '</p></div></div>').join('') + '</div>'
      : emptyHtml('暂无记录', '该分类后端未返回数据。')) + '</div>';
}

export async function mountFeedback(root, ctx) {
  root.innerHTML = pageHead('沟通反馈', '围绕负责学员的执行记录回复提问；空白内容与服务端权限由后端校验。') + loadingHtml();
  let students = [];
  try { students = await loadStudents(ctx.api); }
  catch (error) {
    root.innerHTML = pageHead('沟通反馈', '回复负责学员的提问。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  root.innerHTML = pageHead('沟通反馈', '围绕负责学员的执行记录回复提问；空白内容与服务端权限由后端校验。') +
    studentEmpty(students) +
    '<div class="toolbar" style="margin-bottom:16px">' + studentPicker(students, '', { id: 'feedback-student' }) + '</div>' +
    '<div id="coach-feedback">' + emptyHtml('尚未选择学员', '选择负责学员后读取交流历史。') + '</div>';

  const load = async (studentId) => {
    const target = $('#coach-feedback', root);
    if (!studentId) { target.innerHTML = emptyHtml('尚未选择学员', '选择负责学员后读取交流历史。'); return; }
    target.innerHTML = loadingHtml('正在读取交流历史…');
    try {
      const payload = await ctx.api.get('/api/coach/students/' + encodeURIComponent(studentId) + '/feedback');
      const list = extractList(payload);
      target.innerHTML = list.length ? '<div class="stack">' + list.map((item) => feedbackCard(item, { replyAction: true })).join('') + '</div>'
        : emptyHtml('暂无交流', '该学员还没有提问或反馈记录。');
      target.querySelectorAll('[data-reply-id]').forEach((form) => {
        form.addEventListener('submit', async (event) => {
          event.preventDefault();
          const content = form.querySelector('[name="content"]').value.trim();
          if (!content) { toast('回复内容不能为空', 'warn'); return; }
          const button = form.querySelector('button[type="submit"]');
          busy(button, true);
          try {
            await ctx.api.post('/api/coach/questions/' + encodeURIComponent(form.dataset.replyId) + '/reply', { content });
            toast('反馈已发送');
            await load(studentId);
          } catch (error) { toast(error.message, 'error'); busy(button, false); }
        });
      });
    } catch (error) {
      target.innerHTML = errorHtml(error);
    }
  };
  $('#feedback-student', root).addEventListener('change', (event) => load(event.target.value));
}

export async function mountProgress(root, ctx) {
  root.innerHTML = pageHead('进度查看', '与学员端使用同一后端聚合口径；数据不足时显示提示而不是 0。') + loadingHtml();
  let students = [];
  try { students = await loadStudents(ctx.api); }
  catch (error) {
    root.innerHTML = pageHead('进度查看', '查看负责学员进度。') + errorHtml(error);
    bindRetry(root, ctx.reload);
    return;
  }
  root.innerHTML = pageHead('进度查看', '与学员端使用同一后端聚合口径；数据不足时显示提示而不是 0。') +
    studentEmpty(students) +
    '<div class="toolbar" style="margin-bottom:16px">' + studentPicker(students, '', { id: 'progress-student' }) + '</div>' +
    '<div id="coach-progress">' + emptyHtml('尚未选择学员', '选择负责学员后读取进度。') + '</div>';

  const load = async (studentId) => {
    const target = $('#coach-progress', root);
    if (!studentId) { target.innerHTML = emptyHtml('尚未选择学员', '选择负责学员后读取进度。'); return; }
    target.innerHTML = loadingHtml('正在读取学员进度…');
    try {
      const payload = await ctx.api.get('/api/coach/students/' + encodeURIComponent(studentId) + '/progress');
      target.innerHTML = renderProgress(payload);
    } catch (error) {
      target.innerHTML = errorHtml(error);
    }
  };
  $('#progress-student', root).addEventListener('change', (event) => load(event.target.value));
}
