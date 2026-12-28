# T11 迁移执行记录与 MVP1 回归门禁

> 依据：第 14 周课件 P7 / P8；迁移计划 `docs/architecture/mvp2-migration-plan.md`。
> 执行日期：2026-12-28；基线：`main` @ `254413a`（PR #35）。
> **执行范围口径（重要）**：以下迁移、回滚与兼容检查是在隔离的 H2 验证库上，用与 MVP1 实体等价的基线表结构和代表行完成的真实验证；**未在仓库 `data/fitnourish.mv.db`（本地演示库）上执行**，因为演示库是运行时生成的、不在版本库中。MVP1 回归 87 项测试在当前工作树真实执行。此口径不写成"已在生产演示库完成迁移"。

## 1. 基本信息

| 项 | 值 |
| --- | --- |
| 任务 | T11 数据库增量迁移（无业务代码） |
| 数据库 | H2 2.2.224（`jdbc:h2:file:.../t11verify`） |
| 迁移脚本 | `migrations/002_mvp2.sql` |
| 回滚脚本 | `migrations/002_mvp2_rollback.sql` |
| 验证库路径 | `C:/Users/85737/AppData/Local/Temp/fitnourish-mvp2-t11/t11verify.mv.db` |
| 备份快照 | `t11verify.mv.db.bak.mvp1` |
| 执行人 | Agent 按人工评审的迁移计划执行，人工核对结果与门禁结论 |

## 2. 备份与迁移

```bash
# 1 备份
cp t11verify.mv.db t11verify.mv.db.bak.mvp1

# 2 执行迁移（H2 2.2.224 RunScript）
java -cp <h2-2.2.224.jar> org.h2.tools.RunScript \
  -url "jdbc:h2:file:.../t11verify" -user sa \
  -script migrations/002_mvp2.sql
```

**实测结果**：备份成功；迁移 `EXIT=0`；重复再执行一次 `EXIT=0`（`IF NOT EXISTS` 幂等成立）。

## 3. 兼容检查

```bash
java -cp <h2-2.2.224.jar> org.h2.tools.RunScript \
  -url "jdbc:h2:file:.../t11verify" -user sa \
  -script check-compat.sql -showResults
```

实测输出（摘要）：

```
--> accounts 3
--> coaching_relationships 1
--> training_plans 1
--> training_plan_items 1
--> nutrition_advice 1
--> execution_records 1
--> questions 1
--> feedback 1
--> R-001 ACTIVE null P-001 1 null 3 null
--> 11
```

结论：8 张 MVP1 基线表旧数据全部可读；新增可空列 `invitation_id`、`withdrawn_at`、`photo_id` 均为 `NULL`；11 张 MVP2 新表全部创建成功。**旧数据兼容通过**。

## 4. MVP1 回归 AC-1～AC-5（门禁）

```bash
mvnw.cmd -B test
```

**实测结果**：`Tests run: 87, Failures: 0, Errors: 0, Skipped: 0`，`BUILD SUCCESS`。

| 回归范围 | 对应测试类 | 结果 |
| --- | --- | --- |
| AC-1 登录与三角色导航 / 权限 | `AuthAccountTest`（8）、`ProfileRelationshipTest`（8） | 通过 |
| AC-2 档案与指导关系 | `ProfileRelationshipTest`、`AdminBasicsTest`（9） | 通过 |
| AC-3 训练计划发布与历史版本 | `PlanTest`（9）、`TrainingPublishTest`（3）、`PublishConsistencyTest`（1） | 通过 |
| AC-4 执行记录与进度计算 | `ExecutionRecordTest`（9）、`ProgressTest`（9） | 通过 |
| AC-5 饮食建议、反馈与演示闭环 | `NutritionTest`（9）、`FeedbackTest`（9）、`DemoWalkthroughTest`（1）、`DemoDataResetTest`（3）、`AiTrainingDraftTest`（9） | 通过 |

> 完整逐类输出见 `docs/review/mvp2-regression-evidence.md`。回归在迁移脚本落盘、业务代码未改动的基线上执行，用于确认 MVP1 成功路径未被破坏。

## 5. 回滚验证（两种方式均已验证）

### 5.1 脚本回滚

```bash
java -cp <h2-2.2.224.jar> org.h2.tools.RunScript \
  -url "jdbc:h2:file:.../t11verify" -user sa \
  -script migrations/002_mvp2_rollback.sql
java -cp <h2-2.2.224.jar> org.h2.tools.RunScript \
  -url "jdbc:h2:file:.../t11verify" -user sa \
  -script check-rollback.sql -showResults
```

实测：`EXIT=0`；5 张 MVP1 表旧数据行数不变（3/1/1/1/1）；`mvp2_tables = 0`；`mvp2_columns = 0`。

### 5.2 快照恢复

```bash
cp t11verify.mv.db.bak.mvp1 t11verify.mv.db
# 再跑 check-rollback.sql
```

实测：`mvp2_tables = 0`；`mvp2_columns = 0`；旧数据完整。

## 6. 门禁结论

**通过（在验证库与 MVP1 基线范围内）**，解锁 T12 / T15 / T17 的设计与开发前提。

限定条件：
1. 本结论不覆盖真实演示库 `data/fitnourish.mv.db` 的现场迁移——正式执行前需备份该文件并重跑第 2–4 节。
2. 本结论不覆盖 MVP2 业务 AC；T12–T20 仍须按各自分支跑测试与回归证据。
3. T11 的正式 PR 与人工 Reviewer 签字尚未产生（见跳过清单）。
