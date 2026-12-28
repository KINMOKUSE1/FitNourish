# T11–T20 合并顺序与冲突处理清单（MVP2）

- 生成日期：2026-12-28
- 依据：`plans/mvp2-plan.md` 依赖关系、`spec/mvp2-scope.md` 18 条 AC、`docs/architecture/adr-002-mvp2-concurrency.md`、`docs/review/mvp2-task-boundaries.md` 与 PR #79、#90–#96 实测记录
- 基线：`main` @ `254413a`（PR #35 可运行 MVP1）
- 当前状态：**#79、#90–#99 全部已合并入 `main`；T19 / T20 已完成，MVP2 全量回归 116 项全绿**

> 与第 10 周旧清单的区别：旧清单 `docs/review/merge-order-and-conflict-checklist.md` 记录 T01–T12（Issue #9–#20、PR #21–#32），已于 2026-12-10 被 PR #35 替代并全部关闭；本文件只覆盖 MVP2 增量，避免沿用已失效的"12 条 PR 全部 open"口径。

## 一、三条硬约束

1. **T11 先行门禁**：`migrations/002_mvp2.sql` / `002_mvp2_rollback.sql` 与 MVP1 回归证据（`docs/review/t11-migration-execution.md` 第 6/7 节、`mvp2-regression-evidence.md`）未进 `main` 前，不得启动 T12 / T15 / T17 业务开发。实测结论仅限隔离 H2 验证库与 MVP1 基线 87 项测试。
2. **受保护文件只读**：`src/main/java/com/fitnourish/auth/**`、`plan/PlanService.java`、`record/RecordService.java`、`progress/ProgressService.java`、`relationship/RelationshipService.java`、`src/main/resources/application.yml`、`migrations/002_mvp2.sql`（T11 以外任务）默认只读；确需修改须显式授权 + 影响说明 + 回归证据（见 `docs/review/mvp2-context-rules.md` 第 2 节）。实际仅 T12 / T14 按裁决授权触碰，均以"只增可空列/视图字段"方式向后兼容。
3. **一个任务一个可评审 PR**：每条 PR 合并后立即跑 `./mvnw.cmd -B test`，绿灯才继续下一条；冲突解决后须**再跑一次**全量回归（`pr-mvp2-crossmodule.md` 第 5 节）。

## 二、推荐合并顺序与实际结果

| 序 | 任务 | Issue / PR | 分支 | 依赖 | 冲突风险 | 实际结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 文档与迁移前置 | #79（已合并） | `docs/week13-14-mvp2-deliverables` | 无 | 无（基于 `main` `254413a`，17 个新增文件，零修改 MVP1 文件） | ✅ 合并入 `main`（`2827997a`） |
| 1 | T11 数据库增量迁移 | #80 / 随 #79 | 已随 #79 交付脚本与门禁 | #79 口径 | `migrations/002_mvp2.sql` 唯一所有权归 T11 | ✅ 隔离库迁移/回滚/兼容 + 87 项回归 |
| 2 | T12 一次性邀请与指导关系 | #81 / #90（已合并） | `feature/issue-81-invitation` | T11 | `RelationshipService.java` 受保护；方案 A 判定须与 ADR-002 一致 | ✅ 91 项全绿；授权触碰 3 个受保护文件 |
| 3 | T13 引导填档与目标 | #82 / #91（已合并） | `feature/issue-82-profile-goals` | T12 | 复用 T12 关系判定，不另写权限副本 | ✅ 94 项全绿；无受保护文件触碰 |
| 4 | T14 计划版本替换与撤回 | #83 / #92（已合并） | `feature/issue-83-plan-versioning` | T11 | `PlanService.java` 受保护；版本链与 T16/T17 共享状态 | ✅ 98 项全绿；授权触碰 4 个受保护文件 |
| 5 | T15 动作库/食物库与模板 | #84 / #93（已合并） | `feature/issue-84-libraries-templates` | T11 | 管理员目录与既有 `AdminStore` 可能同名，需复用而非覆盖 | ✅ 100 项全绿；不覆盖 MVP1 目录 |
| 6 | T16 两类计划交付与草稿转人工 | #85 / #94（已合并） | `feature/issue-85-plan-delivery` | T15、T14 | 依赖 T15 模板启用项与 T14 版本链；`ai-stub` 草稿不得直接发布 | ✅ 102 项全绿 |
| 7 | T17 执行记录与定时扫描 | #86 / #95（已合并） | `feature/issue-86-records-idempotency` | T11、T16 | `requiredSets` 服务端汇总口径不变；`photo_id` 与 T19 共享 | ✅ 105 项全绿；新增 `003_t17_due_scans.sql`，未改 `002_mvp2.sql` |
| 8 | T18 记录提问/回复与私聊未读 | #87 / #96（已合并） | `feature/issue-87-feedback-chat` | T17 | 复用 T12 关系判定；管理员不可见与 BP-02 演示入口区分 | ✅ 109 项全绿 |
| 9 | T19 进度照片单张授权与并发 | #88 / #98（已合并） | `feature/issue-88-photos` | T12、T17 | 唯一约束已在 #79 迁移脚本落地；不得改约束或改用应用层锁 | ✅ 113 项全绿；JPA 实体唯一约束与迁移脚本一致，双线程 1 成功 + 1 个 409 |
| 10 | T20 AI 草稿约束与全量回归 | #89 / #99（已合并） | `test/issue-89-regression` | T12–T19 | 汇总型任务，只补测试与证据，不改业务实现 | ✅ 116 项全绿；两类 AI 草稿约束与三角色权限回归通过 |

> 关键路径：`#79 → T11 → T12 → T14 / T15 → T16 → T17 → T18 / T19 → T20`。实际执行中 T12–T18 严格按上表顺序逐条 PR 合并，每条均跑全量回归，**未发生需人工解冲突的合并冲突**。

## 三、冲突预判与处理规则

| # | 冲突点 | 涉及任务 | 预判与处理 |
| --- | --- | --- | --- |
| 1 | `migrations/002_mvp2.sql` / 回滚脚本 | T11（唯一所有者） | 其他任务一律不改；T17 需要 `plan_due_scans` 时独立新增 `003_t17_due_scans.sql`，未触碰受保护脚本；若业务发现约束或列缺口，提给 T11 负责人统一变更并按 ADR-002 第 5 节复跑 spike 与回归 |
| 2 | 指导关系判定（方案 A 一对一 ACTIVE + 只读历史） | T12、T13、T17、T18、T19 | 以 T12 提供的 `RelationshipService.requireHistoryReader()` / `activeForStudent()` 为单一判定入口；后续任务只调用，不复制"谁可看谁"逻辑 |
| 3 | 计划/饮食状态机与版本链 | T14、T16、T17 | T14 先合入，T16 发布与 T17 扫描消费 `superseded_by` / `withdrawn_at`，未沿用 MVP1 的"直接覆盖"假设 |
| 4 | `requiredSets` 与 `threads[].feedbacks[]` 契约 | T17、T18、T20 | 按 BP-04 / BP-06 / BP-07 固定契约：训练记录请求体不含 `requiredSets`（服务端按 `items[]` 汇总）；响应结构不改名不删字段 |
| 5 | 共享文档（Spec / Plan / 评审记录） | 全部任务 | 各任务只追加自己的记录段落或独立文件，不整文件覆盖；合并前 `git diff` 对照 `main` |
| 6 | MVP1 受保护文件与依赖配置 | 全部任务 | 不新增依赖、不改 `application.yml`、不改登录成功响应与状态码；T12 / T14 触碰均已按裁决授权并附影响说明 |
| 7 | 编号与分支命名撞车 | 全部任务 | #80–#89 已创建并指派，与 `plans/mvp2-plan.md` 一致；分支按 `feature/issue-<编号>-<slug>` 命名，创建前先核对远端同名分支 |

## 四、合并门禁（每条 PR 必过）

1. 附 `docs/review/mvp2-regression-evidence.md` 摘要 + 本任务新增 AC 测试结果；无回归证据不进入实质评审。✅ #90–#96 全部满足
2. PR 描述含 `docs/review/pr-mvp2-crossmodule.md` 第 3 节三栏：跨模块影响 / 回归证据 / 幂等并发。✅ #90–#96 全部满足
3. 幂等键、状态守卫与 ADR-002 结论在代码中可追溯（T14 / T17 / T19 必查）。✅ T14 / T17 / T19 全部落地
4. `./mvnw.cmd -B test` 全绿；冲突解决后重跑一次。✅ 91 → 94 → 98 → 100 → 102 → 105 → 109 → 113 → 116
5. 跨模块人工评审签字与 Projects 看板状态由管理员/Reviewer 登记，Agent 不代签。⏳ 外部待办
