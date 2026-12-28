# MVP2 AI 使用说明

> 依据：第 13 周 P4 / P10 / P11、第 14 周 P5 / P15 / P16；口径：如实记录 AI 做了什么、人工做了什么、什么尚未执行。

## 1. 本次 AI 协作范围（2026-12-28）

| 类别 | 内容 | 人工核对 |
| --- | --- | --- |
| 文档产出 | `spec/mvp2-scope.md`、`plans/mvp2-plan.md`、`docs/architecture/mvp2-migration-plan.md`、`docs/review/mvp2-task-boundaries.md`、`CLAUDE.md`、`.cursorignore`、第 14 周五份记录 | 按第 13/14 周课件检查表逐项核对 |
| 迁移脚本 | `migrations/002_mvp2.sql`、`migrations/002_mvp2_rollback.sql`（按人工评审的迁移计划生成） | 人工在 H2 验证库实跑迁移、兼容、回滚与快照恢复 |
| 回归执行 | `mvnw.cmd -B test` | 87 项通过，0 失败 / 0 错误 / 0 跳过 |
| 资产回写 | BP-01～BP-08 → AC；H-01～H-18 → `CLAUDE.md` 黑名单；补丁经验 → 检查项 | 第 12 周复盘资产回写四条检查全勾 |

## 2. 人工先定、Agent 不自由发挥的部分

- T11 迁移计划与回滚方案：人工先写并评审，Agent 按计划生成脚本。
- T14 状态机与幂等键、T17 定时扫描幂等键、T19 并发 spike / ADR-002：人工先定，未定不得硬写。
- 任务负责人、GitHub Issue 编号、看板列与验收签字：需团队决策，本次**跳过，未擅自填写**。

## 3. 未执行 / 未验证（不写成已完成）

1. T12–T19 业务代码与对应 PR 未开发、未提交，PR 双层评审未发生。
2. 真实演示库 `data/fitnourish.mv.db` 未现场迁移；验证结论仅覆盖隔离 H2 验证库与 MVP1 基线。
3. MVP2 的 18 条增量 AC 未逐条实测；真实 AI 服务暂缓，当前仅模拟输出。
4. GitHub Projects 看板未更新（权限不足 + 令牌失效）；交叉验收签字与补丁复查未填写。
5. 本文件所记产物为本地分支 `docs/week13-14-mvp2-deliverables`，尚未推送远端、未开 PR。
