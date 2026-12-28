# MVP2 人工裁决与决策记录（2026-12-28）

> 口径：只记录人工明确给定的决策与 Agent 实测结论；未裁决、未执行项不写成已完成。
> 对应 PR：#79（`docs/week13-14-mvp2-deliverables` → `main`）。

| 编号 | 决策项 | 人工结论 | 落点 | 实测 / 状态 |
| --- | --- | --- | --- | --- |
| D-01 | 第 13/14 周交付口径与验证范围 | 按 FitNourish 业务域落地；遇需询问项先跳过，不影响的部分继续完成；迁移验证在隔离 H2 验证库执行，不冒充真实演示库 | `spec/mvp2-scope.md`、`docs/review/t11-migration-execution.md` 第 0/6 节 | 隔离库迁移/兼容/回滚/快照恢复 PASS；MVP1 87 项回归全绿 |
| D-02 | T11–T20 分工与 Issue 编号 | 4 位协作者全覆盖、每人 2–3 项，延续第 10 周职责并兼顾依赖接力；顺排编号 #80–#89（#68–#79 由 PR 占用） | `plans/mvp2-plan.md` 第 1 节 | 定版并建单：#80–#89 已创建并指派；KINMOKUSE1 T11/T19，BrainLeech198 T12/T13/T18，HaibaraKaguya T14/T15，yuforever88 T16/T17/T20 |
| D-03 | 一次性邀请与换教练规则 | **方案 A：一对一负责 + 历史只读归档**；一学员同一时刻最多 1 条 `ACTIVE` 关系；接受新邀请时旧关系同事务置 `REPLACED`；旧教练只读查历史、不可写/不可看新数据与照片；新教练只读查全部历史、仅写新关系生效后数据；管理员演示入口保留为 BP-02 显式豁免 | `spec/mvp2-scope.md` 第 3/4/6/7/8 节、`docs/review/mvp2-task-boundaries.md` 第 2 节 | 已解除 T12 设计限制；T12 实现待开发 |
| D-04 | T14 / T17 幂等键与状态机 | T14 `plan_id + published` 状态守卫；T17 定时扫描 `plan_id + scan_date`、执行记录 `student_id + record_date + plan_id`；状态机 `draft → published → (superseded | withdrawn)` | `spec/mvp2-scope.md` 第 5/8 节、`docs/review/mvp2-task-boundaries.md` 第 3/5 节 | 已解除 T14 / T17 "未定不得硬写"限制；实现待开发 |
| D-05 | T19 并发授权 / 邀请控制 | **方案 A：数据库唯一约束 + 事务守卫**（否决 B 悲观锁、C 乐观锁）；`invitations.active_student` / `token_hash`、`coaching_relationships.active_student`、`photo_grants(photo_id, granted_to_id)` 唯一约束；终态置 `NULL` 释放活动唯一性；冲突映射 409 | `docs/architecture/adr-002-mvp2-concurrency.md`（Accepted）、`migrations/002_mvp2.sql`、`002_mvp2_rollback.sql` | H2 2.2.224 双线程 spike 三组均 1 成功 + 1 唯一冲突 + 0 其他异常，`SPIKE_RESULT=PASS`；已解除 T19 限制 |
| D-06 | 真实 AI 服务接入 | **暂缓**（沿用第 11 周 #13/#17 口径）；训练/营养两类 AI 草稿均为明确标识的模拟输出，须 `adopt-as-manual` 才可发布，不写"真实生成成功" | `spec/mvp2-scope.md` 第 8 节第 3 项、`CLAUDE.md` H-14/H-15 | 口径保持；真实服务未接入 |

## 未完成 / 需外部权限

| 项 | 状态 | 责任方 |
| --- | --- | --- |
| GitHub Projects 看板录入 T11–T20 | Issue #80–#89 已建单并指派，但 Projects v2 看板录入未执行：账号 `yuforever88` 为 push/triage，非 admin，Projects v2 写入此前 `FORBIDDEN` | 仓库管理员或授权后代操作 |
| PR #79 人工评审与合并 | PR open，等待人工 Reviewer；无人工签字 | 项目负责人 / Reviewer |
| 第 12 周交叉验收签字与 P0/P1/P2 补丁复查 | 未代填 | 各验收组 |
| 真实演示库 `data/fitnourish.mv.db` 现场迁移 | 未执行；正式迁移前须备份并重跑迁移/兼容/回归 | T11 负责人 |
