# FitNourish MVP2 增量 Spec（预约式课程案例对照版）

> 依据：第 13 周课件《MVP2 增量拆解与 Spec 补充》P5 / P7–P11 / P19–P20。
> 案例映射：课件以"高校图书馆管理系统（预约 / 续借 / 罚款）"举例，本文件按 FitNourish 实际业务域（邀请与指导关系、填档与目标、动作/食物库、两类计划、执行记录、版本替换、反馈私聊、进度照片、AI 草稿）落地为增量 Spec。
> 基线：`main` @ `254413a`（PR #35 可运行 MVP1 演示，H2 文件库 + 中文三角色页面，后端 87 项测试）。
> 口径：只写增量与交互，不重复 MVP1 基础格式；未验证项标注"待验证"，人工裁决项标注"待确认"。

## 1. 增量定位：为什么不能照搬 MVP1

| 维度 | MVP1（`254413a`） | MVP2（本 Spec） |
| --- | --- | --- |
| 起点 | 从零搭建可运行演示 | 在已验收的 MVP1 上增量修改 |
| 主要风险 | 写不出来 | 改坏 MVP1、跨模块冲突、迁移失败、权限泄露 |
| Spec 范围 | 新功能九模块 M01–M09 | 新功能 + 与旧数据 / 旧接口 / 旧权限的交互 |
| 任务类型 | 拆功能 | 拆功能 + 迁移 + spike + 回归 |
| 复杂任务 | 相对少 | T11 迁移、T14 状态机与幂等、T17 定时扫描、T19 并发授权 |

**核心不变量**：MVP2 最大风险不是写不出代码，而是改坏已验收的 MVP1；任何 MVP1 既有成功路径的状态码、字段名、权限判定不得因 MVP2 而变化。

## 2. 新增 / 变更数据（四件事之一）

由 **T11** 单独交付，详见 `docs/architecture/mvp2-migration-plan.md`。

| 类别 | 对象 | 说明 |
| --- | --- | --- |
| 新增表 | `invitations` | 一次性邀请，状态 `PENDING / ACCEPTED / EXPIRED / REVOKED` |
| 新增表 | `body_measurements`、`stage_goals` | 身体测量历史与阶段目标 |
| 新增表 | `exercise_library`、`food_library`、`plan_templates`、`meal_items` | 管理员公共库与教练模板编排 |
| 新增表 | `progress_photos`、`photo_grants` | 进度照片与单张授权 |
| 新增表 | `private_messages`、`unread_markers` | 记录反馈之外的一对一私聊与未读 |
| 变更列 | `coaching_relationships.invitation_id` / `replace_reason` | 可空，旧数据默认 NULL |
| 变更列 | `training_plans.superseded_by` / `withdrawn_at` | 可空，支撑版本替换与撤回 |
| 变更列 | `nutrition_advice.superseded_by` / `withdrawn_at` | 可空，与训练计划对称 |
| 变更列 | `execution_records.photo_id` | 可空，关联进度照片 |

## 3. 与 MVP1 的交互（四件事之二）

| 交互点 | MVP1 现状 | MVP2 约束 |
| --- | --- | --- |
| 登录与会话 | `accounts` + `SessionStore` + `AuthService` 三角色鉴权 | 不新增角色、不改登录成功响应；邀请接受后沿用原会话机制 |
| 指导关系 | `coaching_relationships`，管理员建立、教练结束（最小演示假设，BP-02） | 新增一次性邀请通道，但不撤销管理员演示入口（BP-02 演示豁免）；**一学员同时最多 1 条 `ACTIVE` 关系**（方案 A，2026-12-28 裁决），换教练后旧关系置 `REPLACED`，旧教练仅可只读查历史数据 |
| 计划发布 | `training_plans` / `nutrition_advice` 不可变发布快照 | 新版本通过 `superseded_by` 关联旧版本，旧版本内容不变；撤回只标记 `withdrawn_at` |
| 执行记录 | `execution_records`，训练记录 `requiredSets` 由服务端汇总（BP-06） | 新增按餐记录与照片引用；`requiredSets` 口径不变 |
| 进度计算 | `ProgressService` 按实际记录计算完成率与体重变化 | 新增阶段目标与进度照片对比，原有完成率与体重变化接口字段不变 |
| AI 草稿 | `ai-stub` 模拟输出，须 `adopt-as-manual` 才可发布（BP-01） | 训练/营养两类草稿均沿用同一约束，不把模拟输出描述为真实生成 |

## 4. 状态流转（四件事之三）

- **邀请**：`PENDING → ACCEPTED / EXPIRED / REVOKED`；已非 `PENDING` 的邀请不可再次接受。
- **指导关系**：`ACTIVE → ENDED / REPLACED`；`REPLACED` 时保留历史数据只读可见性。

### 换教练数据权限细则（2026-12-28 人工裁决 · 方案 A：一对一负责 + 历史只读归档）

| 角色 / 对象 | 规则 |
| --- | --- |
| 唯一性 | 同一学员同一时刻最多 1 条 `ACTIVE` 指导关系；接受新邀请时旧关系在同一事务内置 `REPLACED`，唯一性守卫按 `docs/architecture/adr-002-mvp2-concurrency.md` 方案 A（数据库唯一约束 + 事务守卫）实现 |
| 旧教练 | 仅可**只读**查看关系结束前产生的档案、计划、执行记录、反馈；不可写、不可看新关系产生的数据、不可看进度照片（除非单张显式授权） |
| 新教练 | 可**只读**查看全部历史（便于延续指导），**可写仅限新关系生效后**产生的数据；不得改写旧教练时期的历史快照 |
| 管理员 | 保留演示建关系入口，标注为 BP-02 演示豁免，不视为与角色矩阵冲突的新规则 |
| 非负责教练 | 访问非本人负责学员的新数据 → 403；教练学员列表须返回 `relationshipId`（BP-03），不手工拼接 |

> 适用范围：本裁决用于 MVP2 增量设计与 T12 实现；`README.md` / `START-HERE.md` / `context.md` 中"待团队确认"属 MVP1 基线现状描述，待本分支合并后另行同步，不在本 PR 内改动受保护基线文件。
- **计划 / 饮食建议**：`draft → published → (superseded | withdrawn)`；`published` 快照不可原地修改。
- **执行记录**：`CREATED → (WITH_PHOTOS)`；单张照片授权 `GRANTED → REVOKED`。
- **照片授权**：必须逐张显式授权；撤销一张不影响其他照片的授权。

## 5. 异常流与幂等（四件事之四）

> 写法要求：每条 AC 至少 1 个异常流；幂等任务写清幂等键与重复执行预期结果。
> **2026-12-28 人工确认**：T14 与 T17 的幂等键、状态守卫与重复执行预期按本表定版执行（T12 的重复接受邀请守卫同批确认）；T19 并发方案已由 `docs/architecture/adr-002-mvp2-concurrency.md` 定案（方案 A：唯一约束 + 事务守卫，spike 实测 PASS）。

| 场景 | 幂等键 / 守卫 | 重复执行预期 |
| --- | --- | --- |
| 重复接受同一邀请 | `invitation_id` + 状态守卫 `PENDING` | 第二次返回 409 `INVITATION_NOT_PENDING`，不重复建关系 |
| 重复撤回 / 替换计划 | `plan_id` + 状态守卫 `published` | 已 `WITHDRAWN` / `SUPERSEDED` 跳过，不生成新版本 |
| 定时计划到期扫描（T17） | `plan_id + scan_date` 或 `UNIQUE(plan_id, scan_date)` | 同日重复扫描不重复改状态 |
| 执行记录重复提交（T17） | `student_id + record_date + plan_id` + 先查当日记录 | 重复提交返回既有记录，不重复累加 |
| 并发邀请 / 照片单张授权（T19） | 按 ADR-002 方案 A：`invitations.active_student`、`coaching_relationships.active_student`、`photo_grants(photo_id, granted_to_id)` 唯一约束 + 事务守卫，冲突映射 409 | 并发同一资源仅 1 次生效，另一请求 409，不越权泄露 |

## 6. 增量 AC 清单

| AC | 验收标准 | 异常流 | 绑定任务 |
| --- | --- | --- | --- |
| AC-INV-01 | 一次性邀请可生成并通过 token 接受，生成/接受 `coaching_relationships` | 重复接受 / 过期 / 已撤销 → 409 | T12 |
| AC-INV-02 | 换教练后旧教练仅可只读查历史数据，新教练可只读查全部历史、仅可写新数据（方案 A） | 非负责教练访问新学员数据 → 403；旧教练写历史或访问新数据 → 403 | T12 |
| AC-PRO-01 | 引导填档四项字段与身体测量、阶段目标可持久化并查回 | 缺字段提交 → 400，不写半条档案 | T13 |
| AC-PRO-02 | 负责教练可查看学员档案与目标，非负责教练不可见 | 越权查看 → 403 | T13 |
| AC-VER-01 | 计划替换/撤回后历史版本不可变且可按版本查询 | 修改已发布快照 → 拒绝 | T14 |
| AC-VER-02 | 重复替换/撤回幂等，不产生多余版本 | 已终态对象重复操作 → 跳过/409 | T14 |
| AC-LIB-01 | 管理员可维护动作库与食物库，支持启停 | 重复编码 → 409 | T15 |
| AC-LIB-02 | 教练仅能引用启用项编排模板；停用项不进入新计划 | 引用停用项 → 400 | T15 |
| AC-PLAN-01 | 模板可编排并交付训练/营养两类计划，经教练确认后发布 | 未确认直接发布 → 409 | T16 |
| AC-PLAN-02 | AI 模拟草稿显式标识，须 `adopt-as-manual` 才可发布 | `ai-stub` 直接发布 → 409 | T16 |
| AC-REC-01 | 逐组执行与按餐记录提交，`requiredSets` 由服务端按计划汇总 | 无负责关系提交 → 403 | T17 |
| AC-REC-02 | 同日同计划重复提交记录幂等；定时扫描不重复改状态 | 重复提交返回既有记录 | T17 |
| AC-COM-01 | 记录提问、教练回复与一对一私聊未读计数正确 | 越权回复 → 403 | T18 |
| AC-COM-02 | 交流内容仅学员与负责教练可见，管理员不可见 | 管理员/非负责教练读取 → 403 | T18 |
| AC-PHOTO-01 | 进度照片逐张授权，仅被授权者可对比查看 | 未授权读取 → 403 | T19 |
| AC-PHOTO-02 | 并发授权/撤回仅一次生效，不越权泄露 | 并发冲突 → 唯一约束/锁生效 | T19 |
| AC-AI-01 | 训练/营养两类 AI 草稿明确标注模拟，不写"真实生成成功" | 模拟草稿直接发布 → 409 | T20 |
| AC-REG-01 | MVP1 回归 AC-1～AC-5 与三角色权限回归全部通过 | 任一回归失败 → 门禁阻塞 | T20 |

## 7. 第 12 周复盘资产回写（P10 / P11）

> 来源：`docs/week11/spec-badpoints.md`、`docs/week11/ai-hallucination-log.md`、`docs/week11/mvp1-patch-list.md`。
> 本文件显式引用第 12 周坏点 / 幻觉清单，坏点回写到对应 AC，幻觉写入根目录 `CLAUDE.md` 黑名单，补丁经验转为 MVP2 验收标准。

| 编号 | 坏点摘要 | 回写去向 |
| --- | --- | --- |
| BP-01 | AI 草稿发布步骤与 `adopt-as-manual` 冲突 | AC-PLAN-02、AC-AI-01 |
| BP-02 | 管理员建立关系与角色矩阵冲突 | 第 3 节交互约束与第 4 节细则；2026-12-28 裁决保留管理员演示入口作显式豁免，不视为规格变更 |
| BP-03 | 教练学员列表无 `relationshipId` | AC-INV-02 接口约定：列表须返回关系编号，不手工拼接 |
| BP-04 | "五个字段"与计划对象 + `items[]` 层级不清 | AC-REC-01：`requiredSets` 由服务端按 `items[]` 汇总 |
| BP-05 | AC-01-01 只覆盖学员导航 | AC-REG-01 扩展三角色导航与权限回归 |
| BP-06 | 训练记录不应传 `requiredSets` | AC-REC-01 请求体不含 `requiredSets` |
| BP-07 | 反馈历史为 `threads[].feedbacks[]` | AC-COM-01 响应结构按契约固定 |
| BP-08 | 进度文案口径由后端给定 | AC-REG-01 沿用后端口径，前端不重算 |

| 补丁经验来源 | 转为 MVP2 检查项 |
| --- | --- |
| F-01～F-03 导航守卫与 401 清会话 | 每任务 PR 检查项：新增入口必须带角色白名单与路由二次校验 |
| F-05 AI 模拟不可直接发布 | AC-PLAN-02 / AC-AI-01 |
| F-07 关系编号缺口 | AC-INV-02 与 P-01 契约补丁 |
| P-01～P-09 待后端/契约事项 | 第 14 周跨模块增量检查表必查项 |

回写检查四条：见 `docs/review/mvp2-task-boundaries.md` 附录与 `CLAUDE.md`。

## 8. 待确认项（不擅自裁决）

1. 一次性邀请与换教练规则、一名学员是否限一名负责教练：**已裁决（2026-12-28，方案 A）**——一对一负责 + 历史只读归档，细则见第 4 节；管理员演示入口保留作 BP-02 豁免；并发唯一性守卫见 ADR-002 方案 A。
2. T19 并发授权 / 邀请的并发控制方案：**已裁决（2026-12-28，方案 A）**——数据库唯一约束 + 事务守卫，H2 双线程 spike 实测 PASS，详见 `docs/architecture/adr-002-mvp2-concurrency.md`。
3. 真实 AI 服务接入：**暂缓**（沿用第 11 周 #13/#17 口径）。
4. 任务负责人与 GitHub Issue 编号：**已于 2026-12-28 定版**（见 `plans/mvp2-plan.md` 第 1 节：4 位协作者全覆盖、规划编号 #80–#89；GitHub Issue 实体尚未创建，需管理员或负责人建单后生效）。
5. T14 / T17 幂等键与状态机：**已确认（2026-12-28）**，按第 5 节表格执行，解除 `mvp2-task-boundaries.md` 对 T14 / T17 的"未定不得硬写"限制；T19 并发项已由 ADR-002 同步解除。
