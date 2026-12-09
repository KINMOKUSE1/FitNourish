import { esc, pick, idOf, nameOf, extractList, statusOf, sourceOf, unwrap } from '../format.js';
import { $, $$, pageHead, loadingHtml, errorHtml, emptyHtml, toast, busy, formValues, noticeHtml } from '../ui.js';
import { bindRetry } from './student.js';

function quick(href, icon, title, desc) {
  return '<a class="quick-card" href="' + href + '"><span class="q-icon">' + esc(icon) + '</span><strong>' + esc(title) +
    '</strong><p>' + esc(desc) + '</p></a>';
}

export async function mountOverview(root, ctx) {
  root.innerHTML = pageHead('管理工作台', '管理账号、角色与公共动作资料；不进入私人指导记录。') + loadingHtml();
  const [accountsResult, exercisesResult] = await Promise.allSettled([
    ctx.api.get('/api/admin/accounts'),
    ctx.api.get('/api/catalog/exercises'),
  ]);
  const accounts = accountsResult.status === 'fulfilled' ? extractList(accountsResult.value) : [];
  const exercises = exercisesResult.status === 'fulfilled' ? extractList(exercisesResult.value) : [];
  const errors = [accountsResult, exercisesResult].filter((item) => item.status === 'rejected');
  root.innerHTML = pageHead('管理工作台', '管理账号、角色与公共动作资料；不进入私人指导记录。') +
    '<div class="card hero"><div class="hero-grid"><div><p class="eyebrow">ADMIN CONSOLE</p><h2>' + esc(ctx.user.displayName || ctx.user.username || '管理员') +
    '，管理范围止于账号与公共资料。</h2><p>管理员不能查看私人记录、反馈与进度，也不能代替教练发布计划或饮食建议。</p></div>' +
    '<div class="stat-row"><div class="stat"><span class="stat-value">' + (accountsResult.status === 'fulfilled' ? accounts.length : '—') +
    '</span><span class="stat-label">账号</span></div><div class="stat"><span class="stat-value">' +
    (exercisesResult.status === 'fulfilled' ? exercises.length : '—') + '</span><span class="stat-label">公共动作</span></div></div></div></div>' +
    (errors.length ? noticeHtml('warn', '部分数据未能读取：' + errors.map((item) => item.reason.message).join('；')) : '') +
    '<div class="section-title"><h3>管理入口</h3><span>仅管理员可见</span></div><div class="quick-grid">' +
    quick('#/accounts', '账', '账号管理', '创建账号、变更角色、停用与启用。') +
    quick('#/relationships', '⇄', '指导关系', '建立教练与学员的最小演示关系。') +
    quick('#/exercises', '动', '公共动作', '新增动作并控制可用状态。') +
    quick('#/demo', '⟳', '演示数据', '重置后端虚构种子数据。') + '</div>' +
    '<div class="grid-2" style="margin-top:16px"><div class="card"><div class="card-head"><div><h3>权限边界</h3><p>管理权不等于数据权</p></div></div>' +
    '<p class="hint">管理员可维护账号与公共动作，但服务端会拒绝其访问学员档案、训练计划、执行记录、反馈与进度。</p></div>' +
    '<div class="card"><div class="card-head"><div><h3>演示数据</h3><p>虚构数据，不含真实隐私</p></div></div>' +
    '<p class="hint">重置操作会恢复后端种子数据，可能覆盖当前演示期间的修改。请仅在后端已实现 reset 接口时使用。</p></div></div>';
}

function accountIdOf(account) {
  return pick(account, 'id', 'accountId', 'userId', 'username');
}

function enabledOf(account) {
  if (account.enabled === false) return false;
  const status = statusOf(account);
  return status !== 'disabled' && status !== '停用' && status !== 'inactive';
}

function roleOf(account) {
  return pick(account, 'role', 'roleName') || '';
}

export async function mountAccounts(root, ctx) {
  root.innerHTML = pageHead('账号管理', '创建账号、变更角色与启停；角色变更由服务端即时生效。') + loadingHtml();
  try {
    const payload = await ctx.api.get('/api/admin/accounts');
    const accounts = extractList(payload);
    const rows = accounts.map((account) => {
      const id = accountIdOf(account);
      const role = roleOf(account);
      const enabled = enabledOf(account);
      return '<tr><td><strong>' + esc(pick(account, 'displayName', 'username') || id) + '</strong><br><span class="meta">' +
        esc(pick(account, 'username') || id) + '</span></td>' +
        '<td><select data-role-for="' + esc(id) + '">' +
        ['学员', '教练', '管理员'].map((option) => '<option' + (String(role) === option ? ' selected' : '') + '>' + option + '</option>').join('') +
        '</select></td>' +
        '<td><span class="pill ' + (enabled ? 'pill-green' : 'pill-neutral') + '">' + (enabled ? '启用' : '停用') + '</span></td>' +
        '<td class="actions"><button class="btn btn-sm btn-ghost" data-action="save-role" data-id="' + esc(id) + '">保存角色</button>' +
        '<button class="btn btn-sm ' + (enabled ? 'btn-danger' : 'btn-ghost') + '" data-action="toggle-status" data-id="' + esc(id) + '" data-enabled="' + (enabled ? 'true' : 'false') + '">' +
        (enabled ? '停用' : '启用') + '</button></td></tr>';
    }).join('');

    root.innerHTML = pageHead('账号管理', '创建账号、变更角色与启停；角色变更由服务端即时生效。') +
      '<div class="grid-2"><form id="account-form" class="card"><div class="card-head"><div><h3>创建账号</h3><p>角色仅三种</p></div></div>' +
      '<label class="field"><span>账号</span><input name="username" autocomplete="off" required /></label>' +
      '<label class="field"><span>初始密码</span><input name="password" type="password" autocomplete="new-password" required /></label>' +
      '<label class="field"><span>显示名</span><input name="displayName" required /></label>' +
      '<label class="field"><span>角色</span><select name="role"><option>学员</option><option>教练</option><option>管理员</option></select></label>' +
      '<button class="btn btn-primary" type="submit">创建账号</button></form>' +
      '<div class="card"><div class="card-head"><div><h3>操作说明</h3><p>服务端才是权限判定者</p></div></div>' +
      '<p class="hint">角色变更后，服务端按新角色判定后续请求，旧会话不保留旧权限。</p>' +
      '<p class="hint">停用账号后该账号无法登录；再次启用后可恢复登录，业务数据不会被删除。</p></div></div>' +
      '<div class="section-title"><h3>账号列表</h3><span>来自 /api/admin/accounts</span></div>' +
      '<div class="card flush"><div class="table-wrap"><table><thead><tr><th>账号</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="empty-cell">后端未返回账号</td></tr>') + '</tbody></table></div></div>';

    $('#account-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      if (!values.username || !values.password || !values.displayName) { toast('请填写账号、密码与显示名', 'warn'); return; }
      const button = event.currentTarget.querySelector('button[type="submit"]');
      busy(button, true);
      try {
        await ctx.api.post('/api/admin/accounts', values);
        toast('账号已创建');
        ctx.reload();
      } catch (error) { toast(error.message, 'error'); busy(button, false); }
    });

    root.querySelectorAll('[data-action="save-role"]').forEach((button) => {
      button.addEventListener('click', async () => {
        const id = button.dataset.id;
        const select = root.querySelector('[data-role-for="' + CSS.escape(id) + '"]');
        busy(button, true);
        try {
          await ctx.api.patch('/api/admin/accounts/' + encodeURIComponent(id) + '/role', { role: select.value });
          toast('角色已更新');
          ctx.reload();
        } catch (error) { toast(error.message, 'error'); busy(button, false); }
      });
    });

    root.querySelectorAll('[data-action="toggle-status"]').forEach((button) => {
      button.addEventListener('click', async () => {
        const enabled = button.dataset.enabled === 'true';
        if (enabled && !window.confirm('确认停用该账号？停用后将无法登录。')) return;
        busy(button, true);
        try {
          await ctx.api.patch('/api/admin/accounts/' + encodeURIComponent(button.dataset.id) + '/status', { enabled: !enabled });
          toast(enabled ? '账号已停用' : '账号已启用');
          ctx.reload();
        } catch (error) { toast(error.message, 'error'); busy(button, false); }
      });
    });
  } catch (error) {
    root.innerHTML = pageHead('账号管理', '创建账号、变更角色与启停。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

export async function mountRelationships(root, ctx) {
  root.innerHTML = pageHead('指导关系', '演示采用管理员建立关系、负责教练结束关系；每名学员最多 1 条生效关系。') + loadingHtml();
  try {
    const accountsPayload = await ctx.api.get('/api/admin/accounts');
    const accounts = extractList(accountsPayload);
    const coaches = accounts.filter((account) => String(pick(account, 'role')) === '教练' && account.enabled !== false);
    const students = accounts.filter((account) => String(pick(account, 'role')) === '学员' && account.enabled !== false);
    const options = (list) => list.map((account) =>
      '<option value="' + esc(pick(account, 'id', 'accountId')) + '">' + esc(pick(account, 'displayName', 'username')) +
      ' · ' + esc(pick(account, 'id', 'accountId')) + '</option>').join('');

    root.innerHTML = pageHead('指导关系', '演示采用管理员建立关系、负责教练结束关系；每名学员最多 1 条生效关系。') +
      '<div class="grid-2"><form id="relationship-form" class="card"><div class="card-head"><div><h3>建立指导关系</h3><p>选择教练与学员</p></div></div>' +
      '<label class="field"><span>负责教练</span><select name="coachId" required>' +
      (coaches.length ? '<option value="">请选择教练</option>' + options(coaches) : '<option value="">暂无教练账号</option>') + '</select></label>' +
      '<label class="field"><span>学员</span><select name="studentId" required>' +
      (students.length ? '<option value="">请选择学员</option>' + options(students) : '<option value="">暂无学员账号</option>') + '</select></label>' +
      '<button class="btn btn-primary" type="submit"' + (coaches.length && students.length ? '' : ' disabled') + '>建立关系</button>' +
      '<p class="hint">重复建立或该学员已有生效关系时，服务端返回 409；前端只展示真实结果。</p></form>' +
      '<div class="card"><div class="card-head"><div><h3>规则与边界</h3><p>最小演示假设</p></div></div>' +
      '<p class="hint">关系建立后，教练的负责学员列表会立即出现该学员；教练端据此读取档案、计划、记录、反馈与进度。</p>' +
      '<p class="hint">结束关系需由负责教练调用 <code>/api/relationships/{id}/end</code>。当前契约的教练学员列表未返回关系编号，因此教练端提供“按关系编号结束”的输入入口，不虚构编号。</p>' +
      '<div class="record-snapshot" style="margin-top:12px"><span class="chip">管理员建立</span><span class="chip">教练结束</span><span class="chip">最多 1 条生效</span></div></div></div>' +
      '<div class="section-title"><h3>建立结果</h3><span>以后端响应为准</span></div><div id="relationship-result">' +
      emptyHtml('尚未建立关系', '提交后这里显示后端返回的关系编号与状态。') + '</div>';

    $('#relationship-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      if (!values.coachId || !values.studentId) { toast('请选择教练与学员', 'warn'); return; }
      const button = event.currentTarget.querySelector('button[type="submit"]');
      const result = $('#relationship-result', root);
      busy(button, true);
      try {
        const payload = await ctx.api.post('/api/admin/relationships', { coachId: values.coachId, studentId: values.studentId });
        const relation = unwrap(payload, ['relationship', 'data']) || payload;
        result.innerHTML = '<div class="card"><div class="card-head"><div><h3>关系已建立</h3><p>编号 ' + esc(pick(relation, 'id') || '后端未返回') + '</p></div>' +
          '<span class="pill pill-green">' + esc(pick(relation, 'status') || 'ACTIVE') + '</span></div>' +
          '<dl class="kv"><dt>教练</dt><dd>' + esc(pick(relation, 'coachId') || values.coachId) + '</dd>' +
          '<dt>学员</dt><dd>' + esc(pick(relation, 'studentId') || values.studentId) + '</dd>' +
          '<dt>建立时间</dt><dd>' + esc(pick(relation, 'createdAt') || '后端未返回') + '</dd></dl>' +
          '<p class="hint">请记录关系编号；教练端结束关系时需要输入该编号。</p></div>';
        toast('指导关系已建立');
        busy(button, false);
      } catch (error) {
        result.innerHTML = errorHtml(error, '');
        toast(error.message, 'error');
        busy(button, false);
      }
    });
  } catch (error) {
    root.innerHTML = pageHead('指导关系', '管理员建立教练与学员的指导关系。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

export async function mountExercises(root, ctx) {
  root.innerHTML = pageHead('公共动作', '维护全局动作资料；停用只影响新建与待发布计划，历史计划保留原动作信息。') + loadingHtml();
  try {
    const payload = await ctx.api.get('/api/catalog/exercises');
    const exercises = extractList(payload);
    const rows = exercises.map((exercise) => {
      const id = idOf(exercise, 'exerciseId', 'actId');
      const enabled = exercise.enabled !== false && statusOf(exercise) !== 'disabled';
      return '<tr><td><strong>' + esc(pick(exercise, 'name', 'exerciseName') || id) + '</strong><br><span class="meta">' + esc(id) + '</span></td>' +
        '<td><span class="pill ' + (enabled ? 'pill-green' : 'pill-neutral') + '">' + (enabled ? '启用' : '停用') + '</span></td>' +
        '<td class="actions"><button class="btn btn-sm ' + (enabled ? 'btn-danger' : 'btn-ghost') + '" data-action="toggle-exercise" data-id="' + esc(id) +
        '" data-enabled="' + (enabled ? 'true' : 'false') + '">' + (enabled ? '停用' : '启用') + '</button></td></tr>';
    }).join('');

    root.innerHTML = pageHead('公共动作', '维护全局动作资料；停用只影响新建与待发布计划，历史计划保留原动作信息。') +
      '<div class="grid-2"><form id="exercise-form" class="card"><div class="card-head"><div><h3>新增动作</h3><p>名称为空或重名会被服务端拒绝</p></div></div>' +
      '<label class="field"><span>动作名称</span><input name="name" placeholder="例如：哑铃划船" required /></label>' +
      '<button class="btn btn-primary" type="submit">新增并启用</button></form>' +
      '<div class="card"><div class="card-head"><div><h3>资料边界</h3><p>只维护名称与启用状态</p></div></div>' +
      '<p class="hint">本版不维护动作图片、视频、部位与器械分类；这些属于范围外能力。</p></div></div>' +
      '<div class="section-title"><h3>动作列表</h3><span>来自 /api/catalog/exercises</span></div>' +
      '<div class="card flush"><div class="table-wrap"><table><thead><tr><th>动作</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="empty-cell">后端未返回动作</td></tr>') + '</tbody></table></div></div>';

    $('#exercise-form', root).addEventListener('submit', async (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      if (!values.name) { toast('动作名称不能为空', 'warn'); return; }
      const button = event.currentTarget.querySelector('button[type="submit"]');
      busy(button, true);
      try {
        await ctx.api.post('/api/admin/catalog/exercises', { name: values.name });
        toast('动作已新增');
        ctx.reload();
      } catch (error) { toast(error.message, 'error'); busy(button, false); }
    });
    root.querySelectorAll('[data-action="toggle-exercise"]').forEach((button) => {
      button.addEventListener('click', async () => {
        const enabled = button.dataset.enabled === 'true';
        if (enabled && !window.confirm('停用后，新建或待发布计划将不能引用此动作。确认停用？')) return;
        busy(button, true);
        try {
          await ctx.api.patch('/api/admin/catalog/exercises/' + encodeURIComponent(button.dataset.id) + '/status', { enabled: !enabled });
          toast(enabled ? '动作已停用' : '动作已启用');
          ctx.reload();
        } catch (error) { toast(error.message, 'error'); busy(button, false); }
      });
    });
  } catch (error) {
    root.innerHTML = pageHead('公共动作', '维护全局动作资料。') + errorHtml(error);
    bindRetry(root, ctx.reload);
  }
}

export async function mountDemo(root, ctx) {
  root.innerHTML = pageHead('演示数据', '调用后端重置接口恢复虚构种子数据；前端不会在本地伪造成功。') +
    '<div class="grid-2"><div class="card"><div class="card-head"><div><h3>重置演示数据</h3><p>仅管理员可调用</p></div></div>' +
    '<div class="notice notice-warn">重置会覆盖当前演示期间的修改，恢复后端预置的虚构学员、教练、计划、记录与动作数据。请确认没有正在演示的未保存内容。</div>' +
    '<button id="reset-demo" class="btn btn-danger" type="button">重置后端演示数据</button>' +
    '<p class="hint">若后端尚未实现该接口，页面会显示失败，不会显示成功。</p>' +
    '<div id="reset-result" style="margin-top:16px"></div></div>' +
    '<div class="card"><div class="card-head"><div><h3>数据使用边界</h3><p>课程演示</p></div></div>' +
    '<ul class="login-points" style="color:var(--ink-2)"><li><span>1</span>仅使用虚构学员与记录，不写入真实隐私。</li>' +
    '<li><span>2</span>重置后请按演示步骤重新登录对应角色。</li>' +
    '<li><span>3</span>管理员仍不能查看私人记录、反馈与进度。</li></ul></div></div>';

  $('#reset-demo', root).addEventListener('click', async () => {
    if (!window.confirm('确认重置演示数据？当前修改将被覆盖。')) return;
    const button = $('#reset-demo', root);
    const result = $('#reset-result', root);
    busy(button, true, '重置中…');
    try {
      const payload = await ctx.api.post('/api/admin/demo/reset');
      result.innerHTML = '<div class="notice notice-ok">后端已返回重置结果。</div><pre style="white-space:pre-wrap;font-size:11px;background:#f7f9f4;padding:12px;border-radius:10px;overflow:auto">' +
        esc(JSON.stringify(payload, null, 2)) + '</pre>';
      toast('演示数据已重置');
      busy(button, false);
    } catch (error) {
      result.innerHTML = errorHtml(error, '');
      toast(error.message, 'error');
      busy(button, false);
    }
  });
}