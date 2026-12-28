# MVP2 复杂任务人工边界（T11 / T14 / T17 / T19）

> 依据：第 13 周课件 P4 / P5 / P11 / P16 / P17 / P18 / P20；第 14 周课件 P12。
> 口径：标出**不能整体丢给 Agent** 的任务与人工必须先定的设计项；Agent 按人工结论实现并产出测试。

## 1. 四类复杂任务边界

| 类型 | 任务 | 示例 | 为什么不能直接丢给 Agent | 人工先做什么 | Agent 做什么 |
| --- | --- | --- | --- | --- | --- |
| 跨模块迁移 | T11 | 新增 11 张表、4 张既有表加列 | 破坏 MVP1、旧数据兼容、回滚风险 | 写并评审 `docs/architecture/mvp2-migration-plan.md` | 按计划生成 DDL / 迁移 / 回滚脚本与兼容检查 |
| 状态机与版本 | T14 | 计划替换、撤回、历史不可变 | 幂等键与状态转移漏项会产生脏版本 | 人工定状态表与幂等键 `plan_id + 状态守卫` | 按状态表实现服务与单测 |
| 定时 / 幂等 | T17 | 计划到期扫描、执行记录重复提交 | 重复执行重复处理、重复计次 | 人工定幂等键 `plan_id + scan_date`、`student_id + record_date + plan_id` 与重复执行预期结果 | 按幂等键实现扫描与校验 |
| 并发 / 锁 | T19 | 并发邀请、照片单张授权 | 易写竞态、越权泄露 | 先做 spike，产出结果与 ADR-002（事务隔离 / 唯一约束 / 加锁）；**已于 2026-12-28 完成并 Accepted（方案 A，spike PASS）** | 按 ADR-002 实现，不自由发挥 |

## 2. 状态机（人工先画，Agent 按表实现）

- **邀请**：`PENDING → ACCEPTED / EXPIRED / REVOKED`；非 `PENDING` 一律拒绝接受。
- **指导关系（方案 A，2026-12-28 裁决）**：一学员同时最多 1 条 `ACTIVE`；`ACTIVE → ENDED / REPLACED`，接受新邀请时旧关系同事务置 `REPLACED`。旧教练仅只读查历史数据、不可看新数据与照片；新教练只读查全部历史、仅可写新关系生效后的数据；管理员演示入口作 BP-02 豁免保留；并发唯一性按 ADR-002 方案 A（唯一约束 + 事务守卫）。细则见 `spec/mvp2-scope.md` 第 4 节。
- **计划 / 饮食建议**：`draft → published → (superseded | withdrawn)`；`published` 快照不可原地修改，撤回只写 `withdrawn_at`。
- **照片授权**：`GRANTED → REVOKED`；逐张独立，撤销一张不影响其他照片。

## 3. 幂等键清单（T14 / T17 / T19 均已于 2026-12-28 人工确认）

| 任务 | 幂等键 / 守卫 | 重复执行预期 |
| --- | --- | --- |
| T14 | `plan_id` + `published` 状态守卫 | 已 `WITHDRAWN` / `SUPERSEDED` 跳过，不生成新版本 |
| T17 定时扫描 | `plan_id + scan_date` 或 `UNIQUE(plan_id, scan_date)` | 同日重复扫描不重复改状态 |
| T17 执行记录 | `student_id + record_date + plan_id` + 先查当日记录 | 返回既有记录，不重复累加 |
| T19 并发 | ADR-002 方案 A：`invitations.active_student`、`coaching_relationships.active_student`、`photo_grants(photo_id, granted_to_id)` 唯一约束 + 事务守卫 | 同一资源仅 1 次生效，另一请求 409，不越权泄露 |

## 4. 拆法示例（T17 定时与幂等，参照课件 P17）

1. 人工设计：幂等键、状态守卫、重复执行预期、异常流。
2. T17a：记录提交与幂等校验逻辑 + 单测（Agent 实现）。
3. T17b：定时扫描与幂等更新（Agent 实现，按人工幂等键）。
4. T17c：跨模块回归与权限校验（见 `docs/review/mvp2-regression-evidence.md`）。

## 5. 红线

- T11 未跑 MVP1 回归不得启动 T12 / T15 / T17。
- T14 / T17 幂等键与 T19 并发方案（ADR-002 方案 A）均已于 2026-12-28 确认（见第 3 节），可按确认值实现；T19 不得自行改用应用层锁或放松唯一约束。
- 不得越界改任务白名单外 MVP1 受保护文件且不说明；确需修改须显式授权 + 说明影响 + 附回归证据。

## 附录：第 12 周复盘资产回写检查（课件 P11 四条）

| 检查项 | 状态 | 证据 |
| --- | --- | --- |
| `spec-badpoints.md` 中未回写项已在 MVP2 AC 中明确 | ✅ 已回写 | `spec/mvp2-scope.md` 第 7 节 BP-01～BP-08 映射表 |
| `ai-hallucination-log.md` 幻觉已写入 `CLAUDE.md` 黑名单 | ✅ 已落地 | 根目录 `CLAUDE.md` H-01～H-18 禁止项 |
| 第 12 周 P0 / P1 补丁类型已转为 MVP2 任务验收标准 | ✅ 已转化 | `spec/mvp2-scope.md` 第 7 节补丁经验转化表 |
| MVP2 Spec 中注明"引用第 12 周坏点 / 幻觉清单" | ✅ 已注明 | `spec/mvp2-scope.md` 第 7 节开头 |

> 注意：此处"已落地"仅指本分支的回写动作；MVP1 原 Spec 文件与 `docs/week11/mvp1-acceptance.md` 的验收结论、补丁复查签字仍为待人工填写，**未把未完成的验收写成通过**。
