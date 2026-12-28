# MVP2 上下文规则与 Agent 任务下发模板

> 依据：第 14 周课件 P9 / P10 / P16；与根目录 `CLAUDE.md` 黑名单、`agent-rules.md` 并行。
> 口径：窗口大 ≠ 不漂移；不漂移靠"喂得准、边界清、会话短、人工核"。

## 1. 为什么 MVP2 更容易漂移

- 多了 `invitations`、`plan_templates`、`photo_grants` 等目录与模块，MVP2 任务横跨 T11–T20。
- 长会话会让 Agent 忘记"不得改 MVP1 受保护文件"。
- 无关文件、备份、日志、`target/` 占上下文，增加幻觉与越界修改风险。

**两个词**：
- 窗口：模型单次对话能"看到 / 记住"的最大信息量（token），窗口大只是"能装得多"。
- 漂移：忘记约束、越界修改、幻觉、实现逐渐偏离 AC。

## 2. 三个手段与配置落地

| 手段 | 配置 / 做法 | 落点 |
| --- | --- | --- |
| 忽略噪音 | `.cursorignore` 忽略 `target/`、`data/`、`*.bak*`、`*.log`、`coverage/`、归档 | 根目录 `.cursorignore`（本分支新增） |
| 目录级限定 | 提示词写明允许修改的文件 / 目录白名单；白名单外 MVP1 受保护文件默认只读 | 每任务提示词（见第 3 节） |
| 任务级新会话 | 每任务新开会话，重新 `@` Spec / `CLAUDE.md` / 分支，不靠聊天记忆 | 每任务 S2 下发 |

**MVP1 受保护文件（白名单外）**：`src/main/java/com/fitnourish/auth/**`、`plan/PlanService.java`、`record/RecordService.java`、`progress/ProgressService.java`、`relationship/RelationshipService.java`、`src/main/resources/application.yml`、`migrations/002_mvp2.sql`（T11 以外任务）。确需修改须**显式授权 + 说明影响 + 附回归证据**，否则视为越界。

## 3. Agent 任务下发提示词模板（四件套）

> 记录对象是"下发任务的提示词模板"，不是 Agent 产出代码的执行记录（对应课件 P10 口径）。

```
@spec/mvp2-scope.md @CLAUDE.md @docs/architecture/mvp2-migration-plan.md @plans/mvp2-plan.md

任务 T12：一次性邀请与指导关系建立，对应 AC-INV-01 / AC-INV-02。
当前分支：feature/issue-81-invitation（Issue #81，负责人 BrainLeech198）。

约束：只允许修改 src/main/java/com/fitnourish/invitation/**、
      src/test/java/com/fitnourish/invitation/**；
      不得修改 src/borrow 等价的 MVP1 受保护文件（auth/、plan/、record/、relationship/、progress/）；
      不得修改迁移脚本、不得新增依赖；
      邀请与换教练按「方案 A：一对一负责 + 历史只读归档」（spec/mvp2-scope.md 第 4 节），
      并发守卫按 ADR-002 方案 A（docs/architecture/adr-002-mvp2-concurrency.md，
      唯一约束 + 事务守卫，冲突映射 409），不得自行改用应用层锁。

先确认 T11 迁移已执行且 MVP1 回归门禁通过（t11-migration-execution.md 第 6/7 节）；
先生成测试再实现；完成后列出改动文件与越界自查结果。
```

四件套 = **AC / Spec、CLAUDE.md、T11 迁移前提、目录白名单**；反例："把邀请功能写完"。

## 4. 人工核对（第 3 节）

生成后逐项人工核对，不把"Agent 说完成"当验收：

1. `git status` 逐文件核对，对照任务白名单；越界改动一律拒绝并回滚。
2. 核对测试是否先于实现、断言是否对应 AC 与异常流。
3. 核对幂等键 / spike 结论是否被遵守（T14 / T17 / T19）。
4. 核对是否把模拟 AI、替身测试写成真实验收（见 `CLAUDE.md` H-14 / H-15）。
5. Agent 实际改动与人工修改点记录在 PR 描述或 `docs/review/ai-usage-XX.md`。
