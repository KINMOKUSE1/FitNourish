# FitNourish MVP2 任务计划（T11–T20）

> 依据：第 13 周课件 P5 / P12 / P14 / P15 / P19–P20；Spec 依据 `spec/mvp2-scope.md`，迁移依据 `docs/architecture/mvp2-migration-plan.md`，人工边界依据 `docs/review/mvp2-task-boundaries.md`。
> 编号延续 MVP1 的 T1–T10；沿用第 9 周任务表格式，本周只写增量。
> **跳过项**：任务负责人与 GitHub Issue 编号需团队认领后确定，本计划统一标"待认领"，不预占编号、不擅自指派。

## 1. 任务表（10 个任务，每任务绑 1–2 条 AC）

| 任务 | 对应 spec / AC | 任务描述 | 依赖 | 负责人 | 分支规划 |
| --- | --- | --- | --- | --- | --- |
| T11 | `docs/architecture/mvp2-migration-plan.md`（迁移四项验收） | 数据库增量迁移：新增 11 张表、4 张既有表加可空列；交付 `migrations/002_mvp2.sql` 与 `002_mvp2_rollback.sql` | 无（先于业务） | 待认领 | `feature/mvp2-11-migration`（Issue 号待建） |
| T12 | AC-INV-01 / 02 | 一次性邀请与指导关系建立、换教练后历史数据权限 | T11 | 待认领 | `feature/mvp2-12-invitation` |
| T13 | AC-PRO-01 / 02 | 引导填档、身体测量与阶段目标 | T12 | 待认领 | `feature/mvp2-13-profile-goals` |
| T14 | AC-VER-01 / 02 | 计划替换、撤回与历史版本不可变（人工定幂等键与状态机） | T11 | 待认领 | `feature/mvp2-14-plan-versioning` |
| T15 | AC-LIB-01 / 02 | 管理员维护动作库/食物库与教练模板编排 | T11 | 待认领 | `feature/mvp2-15-libraries-templates` |
| T16 | AC-PLAN-01 / 02 | 两类计划交付与 AI 模拟草稿转人工 | T15 | 待认领 | `feature/mvp2-16-plan-delivery` |
| T17 | AC-REC-01 / 02 | 逐组执行、按餐记录与定时扫描幂等（人工定幂等键） | T11、T16 | 待认领 | `feature/mvp2-17-records-idempotency` |
| T18 | AC-COM-01 / 02 | 记录提问、教练回复与一对一私聊未读 | T17 | 待认领 | `feature/mvp2-18-feedback-chat` |
| T19 | AC-PHOTO-01 / 02 | 进度照片单张授权、对比与并发控制（先 spike / ADR-002） | T12、T17 | 待认领 | `spike/mvp2-19-photo-concurrency` → `feature/mvp2-19-photos` |
| T20 | AC-AI-01、AC-REG-01 | 两类 AI 草稿约束、单元测试与 MVP1 全量回归 | T12–T19 | 待认领 | `test/mvp2-20-regression` |

## 2. 颗粒度与依赖

- **一个任务 = 一个可评审 PR**；一个任务绑 1–2 条 AC，超过 3 条必须拆。
- **T11 单独前置**：本质是数据库增量迁移，不是业务逻辑；未过 MVP1 回归门禁不得启动 T12–T19 业务开发。
- **关键路径**：`T11 → T12 → T14 / T15 / T17 → T18 → T20`。
- **T19 先 spike 后实现**：并发授权 / 邀请方案未定前不得硬写。

## 3. 分支规划表与看板

| 分支类型 | 命名 | 说明 |
| --- | --- | --- |
| 迁移 | `feature/mvp2-11-migration` | T11 迁移脚本、回滚脚本、兼容与回归记录 |
| 业务 | `feature/mvp2-<编号>-<slug>` | T12–T18，每条分支对应一条 PR |
| spike | `spike/mvp2-19-photo-concurrency` | T19 并发验证与 ADR-002 |
| 测试 | `test/mvp2-20-regression` | T20 全量回归证据与 AI 草稿约束检查 |

**看板状态**：未执行。GitHub Projects v2 写入此前因权限 `FORBIDDEN` 未能完成，且当前 GitHub 令牌失效；需管理员授权或代操作后再把 T11–T20 录入看板、This Week 放本周启动任务（T11、T12、T15）。此项已跳过，不写成已完成。

## 4. 与第 14 周开发的接口

- 第 14 周按本计划先执行 T11 迁移与 MVP1 回归门禁，通过后才解锁 T12 / T15 / T17。
- 提示词模板与目录白名单见 `docs/review/mvp2-context-rules.md`。
- 跨模块增量检查见 `docs/review/pr-mvp2-crossmodule.md`。
