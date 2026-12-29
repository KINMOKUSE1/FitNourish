# T11–T20 验收对照表（MVP2）

- 生成日期：2026-12-28
- 数据来源：`spec/mvp2-scope.md` 18 条增量 AC、`docs/review/mvp2-decision-log.md` 6 项人工裁决、`docs/review/t11-migration-execution.md`、`docs/review/mvp2-regression-evidence.md`、`docs/architecture/adr-002-mvp2-concurrency.md`、PR #79 / #90–#99 实测记录
- 用途：MVP2 增量验收总表；一眼看清"哪条 AC 已通过、哪条仅有标准、哪条仍待实现"

> **口径说明**：区分三种结论，不混为一谈——
> **① 已验证（限定范围）**＝隔离 H2 验证库、MVP1 基线或 T12–T18 自动化测试实测通过；
> **② 标准已定、待实现**＝AC / 幂等键 / 裁决已确定，但业务代码与测试尚未产生；
> **③ 未覆盖 / 外部待办**＝本轮范围外或需外部权限。
> T12–T20 已全部实现并合入 `main`（PR #90–#99，116 项全绿）；MVP1 87 项与 MVP2 18 条增量 AC 均已实测通过，结论限定于自动化测试与隔离 H2 验证库范围。

## 一、总览

| 任务 | Issue / PR | 负责人 | 对应 AC | 当前状态 | 证据 / 落点 |
| --- | --- | --- | --- | --- | --- |
| T11 迁移 | #80 / #79 | KINMOKUSE1 | 迁移四项验收 | ① 已验证（隔离验证库与 MVP1 基线） | `migrations/002_mvp2.sql`、`docs/review/t11-migration-execution.md` 第 2–7 节 |
| T12 邀请与关系 | #81 / #90 | BrainLeech198 | AC-INV-01 / 02 | ① 已验证（`InvitationTest` 4 项） | `com.fitnourish.invitation`、D-03、ADR-002 |
| T13 填档与目标 | #82 / #91 | BrainLeech198 | AC-PRO-01 / 02 | ① 已验证（`OnboardingTest` 3 项） | `com.fitnourish.onboarding` |
| T14 计划版本 | #83 / #92 | HaibaraKaguya | AC-VER-01 / 02 | ① 已验证（`PlanVersionTest` 4 项） | `com.fitnourish.versioning`、D-04 |
| T15 公共库与模板 | #84 / #93 | HaibaraKaguya | AC-LIB-01 / 02 | ① 已验证（`LibraryTest` 2 项） | `com.fitnourish.library` |
| T16 计划交付 | #85 / #94 | yuforever88 | AC-PLAN-01 / 02 | ① 已验证（`DeliveryTest` 2 项） | `com.fitnourish.delivery`、BP-01 / D-06 |
| T17 记录与扫描 | #86 / #95 | yuforever88 | AC-REC-01 / 02 | ① 已验证（`RecordIdempotencyTest` 3 项） | `com.fitnourish.mvp2record`、`migrations/003_t17_due_scans.sql`、D-04 |
| T18 沟通与私聊 | #87 / #96 | BrainLeech198 | AC-COM-01 / 02 | ① 已验证（`ChatTest` 4 项） | `com.fitnourish.chat`、BP-07 |
| T19 照片与并发 | #88 / #98 | KINMOKUSE1 | AC-PHOTO-01 / 02 | ① 已验证（`PhotoGrantTest` 4 项，双线程 1 成功 + 1 个 409） | `com.fitnourish.photo`、ADR-002、`docs/review/t11-migration-execution.md` 第 7 节 |
| T20 AI 约束与回归 | #89 / #99 | yuforever88 | AC-AI-01、AC-REG-01 | ① 已验证（`AiDraftConstraintRegressionTest` 3 项 + 全量 116 项） | `docs/review/mvp2-regression-evidence.md` 第 3/4/5 节 |

## 二、T11 迁移四项验收

| 验收项 | 命令 / 方法 | 实测结果 | 结论 |
| --- | --- | --- | --- |
| 可执行与幂等 | H2 `RunScript` 连续执行 `002_mvp2.sql` 两次 | 两次 `EXIT=0`；11 张新表建成、4 张既有表加可空列、ADR-002 唯一守卫生效 | ① 通过（隔离验证库） |
| 旧数据兼容 | 8 张 MVP1 基线表代表行 + `check-compat.sql` | 旧数据全部可读；`invitation_id` / `withdrawn_at` / `photo_id` 等新增列均为 `NULL` | ① 通过（隔离验证库） |
| 回滚可执行 | `002_mvp2_rollback.sql` 与快照恢复两条路径 | 均 `EXIT=0`；`mvp2_tables = 0`、`mvp2_columns = 0`、旧数据完整 | ① 通过（隔离验证库） |
| MVP1 回归门禁 | `./mvnw.cmd -B test` | 基线 87 项；T12–T20 合入后 116 项，`Failures: 0, Errors: 0, Skipped: 0`，`BUILD SUCCESS` | ① 通过（当前工作树） |
| T19 并发 spike（ADR-002 补入后复测） | H2 双线程 `ConcurrencySpike.java` | 并发接受邀请 / ACTIVE 关系 / 照片授权三组均 1 成功 + 1 唯一冲突 + 0 其他异常；`SPIKE_RESULT=PASS` | ① 通过（双线程隔离库） |

> 真实演示库 `data/fitnourish.mv.db` 的现场迁移已于 2026-12-29 经用户确认后执行，兼容、回滚、回归与新旧端点冒烟全部通过，证据见 [docs/review/mvp2-live-migration.md](mvp2-live-migration.md)；结论仍限定于本地单进程 H2 演示库。

## 三、18 条增量 AC 逐条对照

| AC | 任务 / Issue | 验收点 | 关键守卫 / 异常流 | 结论 | 限制 |
| --- | --- | --- | --- | --- | --- |
| AC-INV-01 | T12 / #81 | 一次性邀请生成与 token 接受、建立关系 | 重复接受 / 过期 / 撤销 → 409 `INVITATION_NOT_PENDING` | ① 通过（PR #90） | 依赖 T11 与 ADR-002 唯一约束（JPA 唯一约束已落地） |
| AC-INV-02 | T12 / #81 | 换教练后旧教练只读历史、新教练只读全历史仅写新数据（方案 A） | 非负责教练访问新数据 → 403；旧教练写历史或看新数据 → 403；列表返回 `relationshipId` | ① 通过（PR #90） | D-03 已裁决并落地 `requireHistoryReader` |
| AC-PRO-01 | T13 / #82 | 引导填档四项、身体测量与阶段目标可持久化并查回 | 缺字段 → 400，不写半条档案 | ① 通过（PR #91） | 复用 `ProfileService.saveStudent` 四项校验 |
| AC-PRO-02 | T13 / #82 | 负责教练可见档案与目标，非负责教练不可见 | 越权查看 → 403 | ① 通过（PR #91） | 复用 T12 关系判定 |
| AC-VER-01 | T14 / #83 | 计划替换/撤回后历史版本不可变且可按版本查 | 修改已发布快照 → 拒绝 | ① 通过（PR #92） | `superseded_by` / `withdrawn_at` 来自 T11 |
| AC-VER-02 | T14 / #83 | 重复替换/撤回幂等，不产生多余版本 | `plan_id + published` 守卫；已终态跳过 | ① 通过（PR #92） | D-04 已确认 |
| AC-LIB-01 | T15 / #84 | 管理员维护动作库与食物库并启停 | 重复编码 → 409 | ① 通过（PR #93） | 不覆盖 MVP1 `exercises` 目录 |
| AC-LIB-02 | T15 / #84 | 教练仅引用启用项编排模板 | 引用停用项 → 400 | ① 通过（PR #93） | 与 T16 交接 `assertTemplateUsable()` |
| AC-PLAN-01 | T16 / #85 | 模板交付训练/营养两类计划，经教练确认发布 | 未确认直接发布 → 409 | ① 通过（PR #94） | 发布后按 T14 版本链置旧版 `superseded` |
| AC-PLAN-02 | T16 / #85 | AI 模拟草稿显式标识，须 `adopt-as-manual` 才可发布 | `ai-stub` 直接发布 → 409 | ① 通过（PR #94） | BP-01 / D-06 |
| AC-REC-01 | T17 / #86 | 逐组执行与按餐记录提交，`requiredSets` 服务端汇总 | 无负责关系 → 403；请求体不含 `requiredSets` | ① 通过（PR #95） | BP-04 / BP-06 |
| AC-REC-02 | T17 / #86 | 同日同计划重复提交幂等；定时扫描不重复改状态 | `student_id + record_date + plan_id`；`plan_id + scan_date` | ① 通过（PR #95） | 补充脚本 `003_t17_due_scans.sql` |
| AC-COM-01 | T18 / #87 | 记录提问、教练回复与一对一私聊未读计数正确 | 越权回复 → 403；已读标记幂等 | ① 通过（PR #96） | BP-07 响应结构 `threads[].feedbacks[]` |
| AC-COM-02 | T18 / #87 | 交流内容仅学员与负责教练可见，管理员不可见 | 管理员 / 非负责教练读取 → 403 | ① 通过（PR #96） | 与 BP-02 演示豁免区分 |
| AC-PHOTO-01 | T19 / #88 | 进度照片逐张授权，仅被授权者可对比查看 | 未授权读取 → 403 | ① 通过（PR #98） | 约束已在迁移脚本与 JPA 实体同步落地；负责教练亦须逐张授权 |
| AC-PHOTO-02 | T19 / #88 | 并发授权/撤回仅一次生效，不越权泄露 | ADR-002 方案 A 唯一约束 + 事务守卫；冲突 → 409 | ① 通过（PR #98） | `PhotoGrantTest` 双线程断言 1 成功 + 1 个 409 `PHOTO_GRANT_CONFLICT` 与终态释放重建 |
| AC-AI-01 | T20 / #89 | 两类 AI 草稿明确标注模拟，不写"真实生成成功" | 模拟草稿直接发布 → 409 | ① 通过（PR #99） | `source=ai-stub`、`realGeneration=false`，须 `adopt-as-manual` + `confirmed=true`；D-06 暂缓真实 AI |
| AC-REG-01 | T20 / #89 | MVP1 回归 AC-1～AC-5 与三角色权限回归全部通过 | 任一失败 → 门禁阻塞 | ① 通过（PR #99） | 全量 116 项全绿（含 MVP1 87 项与三角色权限回归） |

## 四、人工裁决对照（6 项全部有结论）

| 决策项 | 结论 | 记录 | 落地 |
| --- | --- | --- | --- |
| D-01 验证口径 | 隔离 H2 验证库 + MVP1 基线，不冒充真实演示库 | `docs/review/t11-migration-execution.md` 第 0/6 节 | ✅ |
| D-02 分工与编号 | 4 人全覆盖，#80–#89 已建单并指派 | `plans/mvp2-plan.md` 第 1 节 | ✅ |
| D-03 邀请与换教练 | 方案 A：一对一负责 + 历史只读归档 | `spec/mvp2-scope.md` 第 4 节 | ✅ PR #90 |
| D-04 T14 / T17 幂等 | `plan_id + published`；`plan_id + scan_date`；`student_id + record_date + plan_id` | `spec/mvp2-scope.md` 第 5 节 | ✅ PR #92 / #95 |
| D-05 T19 并发 | 方案 A：唯一约束 + 事务守卫，ADR-002 Accepted，spike PASS | `docs/architecture/adr-002-mvp2-concurrency.md` | ✅ PR #98 落地；`PhotoGrantTest` 双线程 1 成功 + 1 个 409 `PHOTO_GRANT_CONFLICT` + 终态释放重建通过 |
| D-06 真实 AI | 原裁决暂缓；2026-12-29 用户同意推进，待服务商/模型/API Key/预算后实施 | `spec/mvp2-scope.md` 第 8 节、`docs/review/mvp2-decision-log.md` | ✅ PR #94 / #99（当前仍为 `ai-stub` 显式模拟） |

## 五、人工确认与外部权限对照（2026-12-29 更新）

用户本人（`yuforever88`）于 2026-12-29 明确「全部通过」，以下按实际执行情况区分：

1. ✅ **人工评审与第 12 周交叉验收 / P0-P2 补丁复查**：用户本人已确认通过，见 `docs/review/mvp2-decision-log.md` 与 `docs/week11/mvp1-acceptance.md` 第 8 节；不代签课程验收组或第三方 Reviewer。
2. ✅ **本地真实演示库现场迁移**：`data/fitnourish.mv.db` 备份与现场迁移（含 `003_t17_due_scans.sql`）已执行并验证，见 `docs/review/mvp2-live-migration.md`；生产环境迁移仍属外部待办。
3. ⏳ **GitHub Projects 看板录入**：已按授权尝试，令牌缺 `read:project` / `write:project` scope 且账号非管理员；Issue #80–#89 已建单指派，看板未录入，需管理员或补权限后操作。
4. ⏳ **真实 AI 服务接入**：用户已同意推进，待提供服务商 / 模型 / API Key / 预算后实施。
5. ⏳ **生产多实例部署方案**：`docs/architecture/adr-003-multi-instance.md` 草案已起草，待架构评审 Accepted。
