# ADR-003：生产多实例部署方案（草案）

- **状态**：Draft（草案，待架构评审；2026-12-29 用户同意推进本议题，尚未 Accepted）
- **决策者**：待架构评审确认
- **依据**：`adr/001-technology-stack.md`（方案 B 原选型 MySQL 8）、`adr/002-mvp2-concurrency.md`（Accepted，方案 A 唯一约束 + 事务守卫）、`docs/review/mvp2-decision-log.md`（2026-12-29 人工确认记录）、`docs/review/mvp2-live-migration.md`
- **适用范围**：仅生产 / 多实例部署规划；课程演示与当前验收结论仍限定于单进程 Spring Boot + H2 文件库

## 1. 背景与问题

当前实现为单进程 Spring Boot 3.3.5 + H2 文件库（`jdbc:h2:file:./data/fitnourish;AUTO_SERVER=TRUE`，`ddl-auto: update`），会话为内存态 `SessionStore`，进度照片元数据仅存 `storage_key`。该形态满足课程 MVP1/MVP2 演示与 116 项自动化回归，但无法直接横向扩容：

1. **H2 文件库**：`AUTO_SERVER=TRUE` 仅支持同机多 JVM 的有限共享，不支持跨主机多实例并发写，无法满足生产高可用与故障切换。
2. **会话状态**：`SessionStore` 存于单进程内存，多实例下登录态不共享，请求被路由到另一实例即被判未认证。
3. **并发守卫前提**：ADR-002 方案 A 依赖数据库唯一约束（`invitations.active_student`、`coaching_relationships.active_student`、`photo_grants(photo_id, granted_to_id)`）与事务边界；换成共享数据库后约束语义仍成立，但需验证 SQL 方言与隔离级别。
4. **照片文件**：`progress_photos.storage_key` 指向本地文件，多实例下需共享对象存储，否则授权后无法读取。

## 2. 候选方案

| 方案 | 做法 | 优点 | 代价 / 风险 | 结论 |
| --- | --- | --- | --- | --- |
| **A：共享关系库 + 无状态副本（推荐）** | 按 ADR-001 原选型迁移到 MySQL 8（或 PostgreSQL）；会话迁至 Redis；应用副本无状态，负载均衡分发；照片迁至对象存储 | 保留 ADR-002 唯一约束与终态 `NULL` 策略，可水平扩容与故障切换 | 需方言复核 `migrations/002_mvp2.sql`、`003_t17_due_scans.sql`，引入 Redis 与对象存储，补充容器化集成测试与备份演练 | **推荐进入评审** |
| **B：单实例垂直扩容 + 读扩展** | 保持 H2 文件库，仅提升单机资源并做只读快照分离 | 改动最小、成本最低 | 写吞吐与可用性有上限，单点故障仍在；不满足真正多实例 | 备选（仅过渡） |
| **C：H2 AUTO_SERVER 同机多 JVM** | 多进程共享同一 H2 文件 | 无需更换数据库 | 仅同机有效，锁与崩溃恢复不适合生产；与 ADR-002 双线程结论不可外推 | **否决** |

## 3. 若采纳方案 A 的迁移清单（评审通过后才执行）

1. **数据库方言复核**：H2 的 `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 在 MySQL 8 下需改写；`active_student` 终态置 `NULL` + `UNIQUE` 的活动态唯一策略在 MySQL 下同样成立（MySQL `UNIQUE` 允许多个 `NULL`），须补多实例并发 spike 复测。
2. **会话外置**：`SessionStore` 接口不变，新增 Redis 实现替换内存实现，保持 `create / roleOf / usernameOf / invalidate` 契约与三角色鉴权行为不变。
3. **文件存储外置**：`storage_key` 改指向对象存储，照片授权 403 与逐张授权规则不变。
4. **回归门禁**：沿用 `./mvnw.cmd -B test` 116 项基线，另加容器化数据库的多实例并发与故障切换测试；按 `docs/review/mvp2-live-migration.md` 先备份再迁移，禁止删库重来。
5. **回滚预案**：保留迁移前快照与回滚脚本，按 `docs/architecture/mvp2-migration-plan.md` 第 4 节执行。

## 4. 当前结论与边界

本 ADR 为**草案**，不代表已实施或已 Accepted。项目当前可演示、可验收的形态仍是单进程 H2 文件库与 `ai-stub` 模拟草稿；116 项全绿与真实演示库现场迁移的结论**不外推到多实例生产环境**。是否进入方案 A 实施，须待架构评审给出 Accepted 结论。
