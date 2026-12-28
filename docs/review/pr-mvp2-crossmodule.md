# MVP2 跨模块 PR 增量检查（PR 提交后人工评审阶段）

> 依据：第 14 周课件 P11 / P14 / P16；不重复第 10 周基础五项（测试、范围、白名单、幻觉、spec 偏差）。
> **当前状态**：T12–T20 的 9 条业务与回归 PR（#90–#96、#98、#99）已按三栏描述提交并合并；下表记录实际核查结果。**Agent 核查不代表人工 Reviewer 签字**，人工签字仍待外部登记。

## 1. 检查时机与前置条件

- 检查时机：**PR 提交后、人工评审阶段**（Agent 基础评审之后）；开发前看 P7–P8 门禁，开发中看 P9–P12 约束，提交前看 P13 回归证据，本页是评审时检查。
- 前置条件：已附 `docs/review/mvp2-regression-evidence.md`；**没有回归证据，不进入实质检查，直接退回**。

## 2. 跨模块增量检查表（五项）

| # | 检查项 | 当前状态 |
| --- | --- | --- |
| 1 | 是否触碰 MVP1 受保护文件（`auth/`、`plan/PlanService.java`、`record/`、`relationship/`、`progress/`、`application.yml`、`migrations/002_mvp2.sql`）？触碰必须显式授权并说明影响 | ☑ 已核查：#90 触碰 `CoachingRelationship.java`、`RelationshipService.java`、`ProfileService.java`；#92 触碰 `TrainingPlan.java`、`NutritionAdvice.java`、`PlanService.java`、`NutritionService.java`（均按裁决 D-03/D-04 授权，仅增可空列/视图字段，PR 描述已附影响说明）；#91、#93–#96、#98、#99 无触碰 |
| 2 | 是否附 MVP1 回归 AC-1～AC-5 证据（`mvp2-regression-evidence.md`） | ☑ 已核查：#90–#96、#98、#99 全部附当次 `./mvnw.cmd -B test` 全绿摘要（91→94→98→100→102→105→109→113→116） |
| 3 | 是否改变既有接口返回字段 / 状态码？是否向后兼容（旧调用仍成功，不改变 201、不改名、不删字段） | ☑ 已核查：无删字段、无改既有状态码；#90 在 `students[]` 新增 `relationshipId`（BP-03），#92 在计划/营养视图新增 `supersededBy` / `withdrawnAt`；全部为追加字段 |
| 4 | 是否涉及并发 / 定时？幂等键或 spike / ADR-002 结论是否写明 | ☑ 已核查：#90 写明 `invitation_id + PENDING` 与 ADR-002 409 映射；#92 写明 `plan_id + published`；#95 写明双幂等键 `student_id + record_date + plan_id` / `plan_id + scan_date`；#96 写明已读标记 `(account_id, message_id)`；#98 写明 `photo_grants(photo_id, granted_to_id)` 唯一约束 + 事务守卫 + 409 `PHOTO_GRANT_CONFLICT` 与双线程实测；其余 PR 均写明不涉及 |
| 5 | PR 描述是否含"跨模块影响 / 回归证据 / 幂等并发"三栏 | ☑ 已核查：#90–#96、#98、#99 全部含三栏 |

## 3. PR 描述三栏模板

```markdown
## 跨模块影响
- 触碰 MVP1 受保护文件：无 / 有（附显式授权与影响说明）
- 既有接口状态码与字段变化：无 / 有（说明向后兼容方案）

## 回归证据
- 命令：./mvnw.cmd -B test
- 结果摘要：Tests run: 109, Failures: 0, Errors: 0, Skipped: 0
- 链接：docs/review/mvp2-regression-evidence.md

## 幂等与并发
- 幂等键 / 状态守卫：...
- spike / ADR-002 结论：...（T19 适用）
```

## 4. 接口向后兼容口径（P11）

- **兼容**：无欠款/旧条件用户调既有成功路径仍返回原状态码与字段；仅新条件用户走新错误分支（如 `409 INVITATION_NOT_PENDING`）。
- **不兼容（禁止）**：把成功码 201 改成 200；改字段名；要求所有旧请求多传参数；删除/改变 MVP1 已有返回字段。
- **实测**：MVP1 87 项测试在 T12–T20 全部合入后仍全绿（总计 116 项），无向后兼容破坏。

## 5. 冲突处理

1. 先拉最新 `main` 到任务分支，解冲突后**再跑一次 MVP1 回归**。
2. 冲突涉及 MVP1 受保护文件，Reviewer 要求单独授权说明并补回归证据。
3. 记录位置：PR 描述 + 本文件。
4. 实际执行：#90–#96、#98、#99 按 `main` 顺序依次合入，**未发生需人工解冲突的合并冲突**；每条 PR 合并前均跑全量回归。

## 6. 记录位置

本文件第 2、3、4 节对应课件 `pr-mvp2-crossmodule.md` 第 2、3 节；幂等与并发细则见 `docs/review/mvp2-task-boundaries.md` 第 3 节。
