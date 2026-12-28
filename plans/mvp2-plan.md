# FitNourish MVP2 任务计划（T11–T20）

> 依据：第 13 周课件 P5 / P12 / P14 / P15 / P19–P20；Spec 依据 `spec/mvp2-scope.md`，迁移依据 `docs/architecture/mvp2-migration-plan.md`，人工边界依据 `docs/review/mvp2-task-boundaries.md`。
> 编号延续 MVP1 的 T1–T10；沿用第 9 周任务表格式，本周只写增量。
> **分工与编号口径（2026-12-28 定版并建单）**：按仓库 4 位协作者（KINMOKUSE1 / BrainLeech198 / HaibaraKaguya / yuforever88）全覆盖分配，每人 2–3 项；延续第 10 周专业分工并兼顾依赖接力。GitHub Issue 与 PR 共用编号序列，当前最大 Issue #67、最大 PR #79，故顺排为 **#80–#89**（#68–#79 已由 PR 占用）。**#80–#89 Issue 实体已于 2026-12-28 创建并按上表指派负责人**；T12–T20 全部业务与回归 PR（#90–#96、#98、#99）已合入 `main`，全量回归 116 项全绿。

## 1. 任务表（10 个任务，每任务绑 1–2 条 AC）

| 任务 | Issue | 对应 spec / AC | 任务描述 | 依赖 | 负责人 | 分支规划 |
| --- | --- | --- | --- | --- | --- | --- |
| T11 | #80 | `docs/architecture/mvp2-migration-plan.md`（迁移四项验收） | 数据库增量迁移：新增 11 张表、4 张既有表加可空列；交付 `migrations/002_mvp2.sql` 与 `002_mvp2_rollback.sql`；脚本与门禁证据已随 PR #79 先行落地 | 无（先于业务） | KINMOKUSE1 | `feature/issue-80-migration`（如需单任务单 PR 可从 PR #79 拆出） |
| T12 | #81 | AC-INV-01 / 02 | 一次性邀请与指导关系建立、换教练后历史数据权限 | T11 | BrainLeech198 | `feature/issue-81-invitation` |
| T13 | #82 | AC-PRO-01 / 02 | 引导填档、身体测量与阶段目标 | T12 | BrainLeech198 | `feature/issue-82-profile-goals` |
| T14 | #83 | AC-VER-01 / 02 | 计划替换、撤回与历史版本不可变（幂等键已定，见边界文档第 3 节） | T11 | HaibaraKaguya | `feature/issue-83-plan-versioning` |
| T15 | #84 | AC-LIB-01 / 02 | 管理员维护动作库/食物库与教练模板编排 | T11 | HaibaraKaguya | `feature/issue-84-libraries-templates` |
| T16 | #85 | AC-PLAN-01 / 02 | 两类计划交付与 AI 模拟草稿转人工 | T15 | yuforever88 | `feature/issue-85-plan-delivery` |
| T17 | #86 | AC-REC-01 / 02 | 逐组执行、按餐记录与定时扫描幂等（幂等键已定，见边界文档第 3 节） | T11、T16 | yuforever88 | `feature/issue-86-records-idempotency` |
| T18 | #87 | AC-COM-01 / 02 | 记录提问、教练回复与一对一私聊未读 | T17 | BrainLeech198 | `feature/issue-87-feedback-chat` |
| T19 | #88 | AC-PHOTO-01 / 02 | 进度照片单张授权、对比与并发控制（按 ADR-002 方案 A 实现；spike 与 ADR 已随 PR #79 完成并 Accepted） | T12、T17 | KINMOKUSE1 | `spike/issue-88-photo-concurrency`（spike 已随 PR #79 完成）→ `feature/issue-88-photos` |
| T20 | #89 | AC-AI-01、AC-REG-01 | 两类 AI 草稿约束、单元测试与 MVP1 全量回归 | T12–T19 | yuforever88 | `test/issue-89-regression` |

### 分工依据与人均负载

| 负责人 | 任务 | 数量 | 分配依据 |
| --- | --- | --- | --- |
| KINMOKUSE1 | T11、T19 | 2 | 仓库管理员；承接高权限迁移与并发 spike / ADR-002（延续第 10 周 T02/T04/T11 架构与契约职责） |
| BrainLeech198 | T12、T13、T18 | 3 | 延续第 10 周 T01/T03 登录、档案与关系侧职责，邀请→填档→沟通串成一条线 |
| HaibaraKaguya | T14、T15 | 2 | 延续第 10 周 T05/T06/T07 训练草稿、发布与版本侧职责 |
| yuforever88 | T16、T17、T20 | 3 | 延续第 10 周 T08/T09/T10/T12 计划交付、执行记录与进度回归职责，收尾 T20 全量回归 |

**跨模块依赖接口**：T11（KINMOKUSE1）解锁 T12（BrainLeech198）、T15（HaibaraKaguya）、T17（yuforever88）；T15 → T16（HaibaraKaguya → yuforever88）；T17 → T18（yuforever88 → BrainLeech198）；T12 + T17 → T19（跨两条线）；T12–T19 → T20（yuforever88 汇总回归）。依赖跨人交接处必须按 `docs/review/pr-mvp2-crossmodule.md` 做增量检查。

## 2. 颗粒度与依赖

- **一个任务 = 一个可评审 PR**；一个任务绑 1–2 条 AC，超过 3 条必须拆。
- **T11 单独前置**：本质是数据库增量迁移，不是业务逻辑；未过 MVP1 回归门禁不得启动 T12–T19 业务开发。
- **关键路径**：`T11 → T12 → T14 / T15 / T17 → T18 → T20`。
- **T19 按 ADR-002 实现**：并发方案已于 2026-12-28 定案（方案 A：唯一约束 + 事务守卫，H2 双线程 spike PASS），详见 `docs/architecture/adr-002-mvp2-concurrency.md`；实现不得自行改用应用层锁或放松唯一约束。

## 3. 分支规划表与看板

| 分支类型 | 命名 | 对应 Issue | 说明 |
| --- | --- | --- | --- |
| 迁移 | `feature/issue-80-migration` | #80 | T11 迁移脚本、回滚脚本、兼容与回归记录；当前已随 PR #79 分支 `docs/week13-14-mvp2-deliverables` 先行落地，如需单任务单 PR 再拆出 |
| 业务 | `feature/issue-<编号>-<slug>` | #81–#87 | T12–T18 已逐条建 PR 并合并：`feature/issue-81-invitation`→#90、`feature/issue-82-profile-goals`→#91、`feature/issue-83-plan-versioning`→#92、`feature/issue-84-libraries-templates`→#93、`feature/issue-85-plan-delivery`→#94、`feature/issue-86-records-idempotency`→#95、`feature/issue-87-feedback-chat`→#96 |
| spike | `spike/issue-88-photo-concurrency` → `feature/issue-88-photos` | #88 | T19 并发 spike 与 ADR-002 已随 PR #79 完成并 Accepted；实现分支 `feature/issue-88-photos` → PR #98 已合并（双线程 1 成功 + 1 个 409） |
| 测试 | `test/issue-89-regression` | #89 | T20 两类 AI 草稿约束与三角色权限回归 → PR #99 已合并，全量 116 项全绿 |

**看板状态**：Issue #80–#89 已建单并指派负责人；GitHub Projects v2 看板录入未执行——此前写入因权限 `FORBIDDEN` 失败，当前账号 `yuforever88` 为 push/triage、非 admin（仓库 Settings 不可访问），需管理员授权或代操作后再把 T11–T20 录入看板、This Week 放本周启动任务（T11、T12、T15）。此项已跳过，不写成已完成。

## 4. 与第 14 周开发的接口

- 第 14 周按本计划先执行 T11 迁移与 MVP1 回归门禁，通过后才解锁 T12 / T15 / T17。
- 提示词模板与目录白名单见 `docs/review/mvp2-context-rules.md`。
- 跨模块增量检查见 `docs/review/pr-mvp2-crossmodule.md`。
- 合并顺序与冲突处理见 `docs/review/mvp2-merge-order-and-conflict-checklist.md`；AC 验收对照见 `docs/review/mvp2-acceptance-matrix.md`；人工裁决见 `docs/review/mvp2-decision-log.md`。
