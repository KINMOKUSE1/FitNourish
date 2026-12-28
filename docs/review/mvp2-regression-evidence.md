# MVP2 回归证据（提交 PR 前）

> 依据：第 14 周课件 P13 / P16 / P17；口径：回归证据 = 命令 + 结果 + AC 对照，不是"跑过了"。
> 当前状态：**T11 迁移门禁 + T12–T18 业务 PR 已合入 `main`**（PR #79、#90–#96），全量回归 109 项全绿；T19 / T20 尚未实现，真实演示库现场迁移与真实 AI 服务仍为外部待办。

## 1. 适用范围

| 场景 | 是否必须附回归证据 | 当前状态 |
| --- | --- | --- |
| T11 迁移脚本 / 表结构（已执行） | 是 | ✅ 已附本节与 `t11-migration-execution.md` 证据 |
| 触碰 MVP1 受保护文件（T12 / T14） | 是 | ✅ PR #90 / #92 三栏描述均附影响说明与回归摘要 |
| 跨模块冲突解决后 | 是 | ✅ 逐条 PR 合并后全量回归，无冲突遗留 |
| T12–T18 各业务 PR | 是（MVP1 回归 + 新 AC 测试） | ✅ 已附，见第 5 节逐 PR 汇总 |
| T19 / T20 | 是 | ⏳ 尚未实现，不写成通过 |

## 2. 命令

```bash
# 全量回归（MVP1 AC-1～AC-5 + MVP2 已实现增量 AC）
./mvnw.cmd -B test
```

## 3. 基线与最终回归结果（2026-12-28 实跑）

| 阶段 | 命令 | 结果 |
| --- | --- | --- |
| T11 迁移后 MVP1 基线 | `./mvnw.cmd -B test` | `Tests run: 87, Failures: 0, Errors: 0, Skipped: 0`，`BUILD SUCCESS` |
| T12–T18 全部合入后 | `./mvnw.cmd -B test` | `Tests run: 109, Failures: 0, Errors: 0, Skipped: 0`，`BUILD SUCCESS` |

基线 87 项逐类明细（`test-evidence/backend/` 另有 PR #35 的 13 份历史证据）：

| 测试类 | 用例数 | 失败 / 错误 / 跳过 |
| --- | --- | --- |
| `AdminBasicsTest` | 9 | 0 / 0 / 0 |
| `AuthAccountTest` | 8 | 0 / 0 / 0 |
| `DemoDataResetTest` | 3 | 0 / 0 / 0 |
| `DemoWalkthroughTest` | 1 | 0 / 0 / 0 |
| `FeedbackTest` | 9 | 0 / 0 / 0 |
| `NutritionTest` | 9 | 0 / 0 / 0 |
| `AiTrainingDraftTest` | 9 | 0 / 0 / 0 |
| `PlanTest` | 9 | 0 / 0 / 0 |
| `PublishConsistencyTest` | 1 | 0 / 0 / 0 |
| `TrainingPublishTest` | 3 | 0 / 0 / 0 |
| `ProfileRelationshipTest` | 8 | 0 / 0 / 0 |
| `ProgressTest` | 9 | 0 / 0 / 0 |
| `ExecutionRecordTest` | 9 | 0 / 0 / 0 |

## 4. AC 对照

| AC / 范围 | 证据位置 | 结果 |
| --- | --- | --- |
| MVP1 回归 AC-1～AC-5（登录、档案与关系、计划发布、记录与进度、饮食与反馈） | 上表 13 个测试类，共 87 项；合入 T12–T18 后仍全绿 | ✅ 通过 |
| T11 迁移四项验收（可执行 / 旧数据兼容 / 回滚可执行 / 回归通过） | `docs/review/t11-migration-execution.md` 第 2–5 节 | ✅ 隔离验证库通过 |
| T19 并发 spike（ADR-002 补入后） | `docs/review/t11-migration-execution.md` 第 7 节 | ✅ 双线程隔离库 PASS |
| AC-INV-01～AC-COM-02（T12–T18 共 12 条增量 AC） | 第 5 节逐 PR 测试类（共 22 项新增用例） | ✅ 通过 |
| AC-PHOTO-01 / AC-PHOTO-02（T19） | 仅 spike PASS，业务实现未开始 | ⏳ 待实现 |
| AC-AI-01 / AC-REG-01（T20 汇总门禁） | 真实服务暂缓；全量 109 项已绿但 T19 未纳入 | ⏳ 待 T19 后最终复核 |
| 真实 AI 服务 | 无（暂缓，模拟输出） | ⏳ 待团队确认限制或豁免 |

## 5. 逐 PR 回归汇总（T12–T18）

| PR | 任务 / Issue | 新增测试类 | 新增用例 | 当次全量结果 | 关键守卫 |
| --- | --- | --- | --- | --- | --- |
| #90 | T12 / #81 | `InvitationTest` | 4 | 91 全绿 | 一次性 token、409 `INVITATION_NOT_PENDING`、方案 A 权限 |
| #91 | T13 / #82 | `OnboardingTest` | 3 | 94 全绿 | 四项校验 400 不写半条档案、历史只读 403 |
| #92 | T14 / #83 | `PlanVersionTest` | 4 | 98 全绿 | `plan_id + published` 幂等守卫、版本链不可变 |
| #93 | T15 / #84 | `LibraryTest` | 2 | 100 全绿 | 重复编码 409、停用项引用 400 |
| #94 | T16 / #85 | `DeliveryTest` | 2 | 102 全绿 | 确认门禁 409、`adopt-as-manual`、旧版本 `superseded` |
| #95 | T17 / #86 | `RecordIdempotencyTest` | 3 | 105 全绿 | `student_id + record_date + plan_id`、`plan_id + scan_date`、无 `requiredSets` |
| #96 | T18 / #87 | `ChatTest` | 4 | 109 全绿 | BP-07 结构、越权回复 403、管理员不可见、已读标记幂等 |

累计 22 条新增用例；87 + 22 = 109，与最终全量执行一致。

## 6. 结论

MVP1 基线回归门禁与 T12–T18 增量回归门禁**均通过**，已合入 `main`；T19 / T20 尚未实现，故不宣称 MVP2 18 条 AC 全部完成。跨模块 PR 无回归证据不得进入人工合并；后续 PR 描述须贴本节摘要 + 链接。
