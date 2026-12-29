# 真实演示库现场迁移执行记录（2026-12-29）

> 依据：`docs/architecture/mvp2-migration-plan.md` 第 3/4/6 节、`docs/review/t11-migration-execution.md`（隔离验证库记录）。
> 口径：本文件记录**本地工作区真实演示库** `data/fitnourish.mv.db` 的现场迁移；与 `t11-migration-execution.md` 的隔离 H2 验证库 `t11verify` 区分，不冒充生产环境迁移。执行前已由用户明确确认。

## 1. 基线库来源与备份

执行前工作区尚无 `data/fitnourish.mv.db`（该库由演示程序运行时生成、不入库）。为保证迁移对象是真实 MVP1 演示库而非 MVP2 自动建表产物：

1. 从 `main` @ `254413a`（PR #35，MVP1 最终基线）检出工作树，打包并启动 `start-demo.cmd` 同等命令 `java -jar target/fitnourish-0.1.0-SNAPSHOT.jar --server.port=8081`，生成 `data/fitnourish.mv.db` 与 `DemoDataSeeder` 演示数据；`POST /api/auth/login`（`t001/demo1234`）返回 200，账号 `T-001 / 林小测`。
2. 停止服务释放 H2 锁，将库部署到工作区 `data/fitnourish.mv.db` 并立即备份为 `data/fitnourish.mv.db.bak.mvp1`（32768 bytes，两份 SHA 一致）。
3. 迁移前快照：11 张 PUBLIC 表；`accounts=6`、`coaching_relationships=1`、`training_plans=2`、`training_plan_items=2`、`nutrition_advice=2`、`execution_records=4`、`questions=1`、`feedback=1`。

## 2. 迁移执行与幂等

工具：H2 2.2.224 `org.h2.tools.RunScript`，URL `jdbc:h2:file:./data/fitnourish;AUTO_SERVER=TRUE`，用户 `sa`。

| 顺序 | 脚本 | 结果 |
| --- | --- | --- |
| 1 | `migrations/002_mvp2.sql` | `EXIT=0` |
| 2 | `migrations/002_mvp2.sql`（重复执行） | `EXIT=0`（幂等成立） |
| 3 | `migrations/003_t17_due_scans.sql` | `EXIT=0`（T17 独立脚本，未改 `002_mvp2.sql`） |

## 3. 兼容检查（迁移后实测）

| 检查项 | 实测结果 | 结论 |
| --- | --- | --- |
| PUBLIC 表总数 | 23（11 张 MVP1 旧表 + 11 张 MVP2 新表 + `plan_due_scans`） | 通过 |
| 8 张旧表代表行 | `accounts=6`、`rels=1`、`plans=2`、`items=2`、`advice=2`、`records=4`、`questions=1`、`feedback=1`，与迁移前逐项一致 | 通过 |
| 新增可空列默认 NULL | `coaching_relationships` 三列非空行数 0；`training_plans` 两列非空行数 0；`nutrition_advice` 两列非空行数 0；`execution_records.photo_id` 非空行数 0 | 通过 |
| ADR-002 唯一索引 | `UQ_COACHING_ACTIVE_STUDENT`、`UQ_INVITATION_ACTIVE_STUDENT_INDEX_2`、`UQ_INVITATION_TOKEN_HASH_INDEX_2`、`UQ_PHOTO_GRANT_PAIR_INDEX_7`、`UQ_PLAN_DUE_SCAN_INDEX_2` 共 5 项存在 | 通过 |

## 4. 回滚验证（备份副本，未动现场库）

将 `data/fitnourish.mv.db.bak.mvp1` 复制到临时目录，依次执行 `002_mvp2.sql`、`003_t17_due_scans.sql`、`002_mvp2_rollback.sql`，`ROLLBACK_EXIT=0`。回滚后：PUBLIC 表 12 张（11 张旧表 + T17 独立表 `plan_due_scans`）；`accounts=6`、`rels=1`、`plans=2`、`records=4` 旧数据完整；MVP2 增量列残留数 0。第二条路径（直接恢复快照）由备份文件完整性保证，现场库保持迁移后状态。

## 5. 回归门禁与真实闭环冒烟

- `./mvnw.cmd -B test`（迁移后当前工作树）→ `Tests run: 116, Failures: 0, Errors: 0, Skipped: 0`，`BUILD SUCCESS`。
- 打包当前 `main` 应用并连接迁移后的现场库启动（端口 8081），实测：
  - `t001` / `c001` / `a001` 三角色登录均 200；
  - `GET /api/student/plans` 200，旧计划 `P-001`（`published`、`2026-11-09`）可读；
  - `GET /api/student/progress` 200，`completionRate=67`、`requiredSets=3`、`completedSets=2`、`weight.start=61.5` / `end=62.5` / `change=1.0`，与 MVP1 口径一致；
  - `GET /api/admin/scans/due-plans` 200，MVP2 新端点可用（`{"scans":[]}`）。
- 冒烟后停止服务，现场库保留在迁移后状态，备份 `data/fitnourish.mv.db.bak.mvp1` 保留。

## 6. 结论与边界

本地真实演示库现场迁移、兼容、回滚、回归与新旧端点冒烟均通过；结论限定于本地单进程 H2 演示库，不覆盖生产多实例部署、真实 AI 服务、人工 Reviewer 签字、第 12 周交叉验收与 Projects v2 看板录入。

如需回到 MVP1 现场库状态：停止服务后用 `data/fitnourish.mv.db.bak.mvp1` 覆盖 `data/fitnourish.mv.db` 即可。
