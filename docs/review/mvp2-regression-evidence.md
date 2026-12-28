# MVP2 回归证据（提交 PR 前）

> 依据：第 14 周课件 P13 / P16 / P17；口径：回归证据 = 命令 + 结果 + AC 对照，不是"跑过了"。
> 当前状态：T11 迁移后的 **MVP1 基线回归已实测**；T12–T20 的 Issue #81–#89 已建单并指派，但业务代码与 PR 尚未创建，故新 AC 回归列为待执行，不写成通过。

## 1. 适用范围

| 场景 | 是否必须附回归证据 | 当前状态 |
| --- | --- | --- |
| T11 迁移脚本 / 表结构（已执行） | 是 | ✅ 已附本节证据 |
| 触碰 MVP1 受保护文件（如后续跨模块 PR） | 是 | ⏳ PR 创建后补 |
| 跨模块冲突解决后 | 是 | ⏳ 发生时补 |
| T12–T20 各业务 PR | 是（MVP1 回归 + 新 AC 测试） | ⏳ 任务未开发 |

## 2. 命令

```bash
# MVP1 基线全量回归（AC-1 ~ AC-5 覆盖范围）
mvnw.cmd -B test

# 未来每个业务 PR 须追加（任务就绪后替换 <task>）
# mvnw.cmd -B test -Dtest=com.fitnourish.<task>.*Test
```

## 3. 结果摘要（2026-12-28 实跑）

```
[INFO] Results:
[INFO] Tests run: 87, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

逐类明细：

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

仓库内已有同名测试证据目录 `test-evidence/backend/`（13 份，来自 PR #35）；本节为本次在当前工作树重新执行的实测结果。

## 4. AC 对照

| AC / 范围 | 证据位置 | 结果 |
| --- | --- | --- |
| MVP1 回归 AC-1～AC-5（登录、档案与关系、计划发布、记录与进度、饮食与反馈） | 上表 13 个测试类，共 87 项 | ✅ 通过 |
| T11 迁移四项验收（可执行 / 旧数据兼容 / 回滚可执行 / 回归通过） | `docs/review/t11-migration-execution.md` 第 2–5 节 | ✅ 验证库通过 |
| AC-INV-01～AC-REG-01（MVP2 18 条增量 AC） | `spec/mvp2-scope.md` 第 6 节 | ⏳ 待 T12–T20 实现后逐条补测 |
| 真实 AI 服务 | 无（暂缓，模拟输出） | ⏳ 待团队确认限制或豁免 |

## 5. 结论

MVP1 基线回归门禁**通过**，可作为 T12 / T15 / T17 启动的前置条件；**MVP2 新 AC 回归尚未执行**。跨模块 PR 无回归证据不得进入人工合并；PR 描述须贴本节摘要 + 链接。
