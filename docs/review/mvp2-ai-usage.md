# MVP2 AI 使用说明

> 依据：第 13 周 P4 / P10 / P11、第 14 周 P5 / P15 / P16；口径：如实记录 AI 做了什么、人工做了什么、什么尚未执行。
> 最近更新：2026-12-28（PR #79、#90–#99 全部合并入 `main`，6 项人工裁决全部完成并落地）

## 1. 本次 AI 协作范围（2026-12-28）

| 类别 | 内容 | 人工核对 |
| --- | --- | --- |
| 文档产出 | `spec/mvp2-scope.md`、`plans/mvp2-plan.md`、`docs/architecture/mvp2-migration-plan.md`、`docs/architecture/adr-002-mvp2-concurrency.md`、`docs/review/mvp2-task-boundaries.md`、`CLAUDE.md`、`.cursorignore`、第 14 周评审记录、决策记录与合并/验收清单 | 按第 13/14 周课件检查表逐项核对；6 项裁决由人工逐项给定 |
| 迁移脚本 | `migrations/002_mvp2.sql`、`migrations/002_mvp2_rollback.sql`（按人工评审的迁移计划与 ADR-002 生成）；`migrations/003_t17_due_scans.sql`（T17 补充） | 隔离 H2 验证库实跑迁移、兼容、回滚、快照恢复与双线程并发 spike |
| 业务开发 | T12–T19 共 8 个新增模块（邀请、填档与目标、计划版本、公共库与模板、计划交付、记录幂等与扫描、沟通与私聊、照片授权与并发）及 8 个测试类 | 每条 PR 测试先行、全量回归绿灯后合并（#90–#96、#98） |
| 回归门禁 | T20 新增 `AiDraftConstraintRegressionTest`（两类 AI 草稿约束与三角色权限）+ 全量回归 | `./mvnw.cmd -B test` → **116 项通过，0 失败 / 0 错误 / 0 跳过**（PR #99） |
| 资产回写 | BP-01～BP-08 → AC；H-01～H-18 → `CLAUDE.md` 黑名单；补丁经验 → 检查项 | 第 12 周复盘资产回写四条检查全勾 |
| 远端同步 | 分支 `docs/week13-14-mvp2-deliverables`、8 条 `feature/issue-8x-*` 与 1 条 `test/issue-89-regression` 及对应 PR（Git Data API 精确重建对象） | 远端 `main` 与本地逐次一致；无人工解冲突 |

## 2. 人工先定、Agent 不自由发挥的部分

| 项 | 人工结论 | 证据 |
| --- | --- | --- |
| T11 迁移计划与回滚方案 | 人工先写并评审，Agent 按计划生成脚本 | `docs/architecture/mvp2-migration-plan.md` |
| T11–T20 分工与编号 | 4 位协作者全覆盖，每人 2–3 项；#80–#89 已建单并指派负责人 | `plans/mvp2-plan.md` 第 1 节、`docs/review/mvp2-decision-log.md` D-02 |
| T12–T18、T19 代码开发授权 | 人工明确要求「含 T12–T18 代码与核心 PR、合并进 main 这部分做完」及「继续做 T19 和 T20」 | PR #90–#96、#98、#99 与 `docs/review/pr-mvp2-crossmodule.md` |
| 邀请/换教练规则 | 方案 A：一对一负责 + 历史只读归档，管理员演示入口作 BP-02 豁免 | `spec/mvp2-scope.md` 第 4 节、D-03 |
| T14 / T17 幂等键与状态机 | T14 `plan_id + published`；T17 扫描 `plan_id + scan_date`、记录 `student_id + record_date + plan_id` | `spec/mvp2-scope.md` 第 5 节、`docs/review/mvp2-task-boundaries.md` 第 3 节、D-04 |
| T19 并发方案 | 方案 A：数据库唯一约束 + 事务守卫；否决应用层悲观锁与乐观锁；H2 双线程 spike PASS | `docs/architecture/adr-002-mvp2-concurrency.md`、D-05、PR #98 |
| 真实 AI 服务 | 暂缓，沿用明确标记的模拟输出，不写成"真实生成成功" | `spec/mvp2-scope.md` 第 8 节第 3 项、D-06、PR #99 |

## 3. 未执行 / 未验证（不写成已完成）

1. 真实演示库 `data/fitnourish.mv.db` 未现场迁移；验证结论仅覆盖隔离 H2 验证库、自动化测试（116 项）与单进程双线程并发场景，不覆盖多实例部署。
2. PR #79、#90–#99 已合并，但人工 Reviewer 签字与 Projects 看板状态未登记（Agent 核查不等于人工签字；账号非管理员，Projects v2 写入 `FORBIDDEN`）。
3. 第 12 周交叉验收签字、验收结论、补丁 P0/P1/P2 复查未代填；真实 AI 服务暂缓，当前仅模拟输出。
