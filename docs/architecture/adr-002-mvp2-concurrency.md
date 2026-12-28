# ADR-002：MVP2 并发邀请与照片单张授权控制

- **状态**：Accepted（2026-12-28 人工裁决 + H2 并发 spike 实测）
- **决策者**：项目负责人（用户提供方案 A 裁决）
- **适用任务**：T19（Issue #88，KINMOKUSE1）；约束 T11 迁移脚本 `migrations/002_mvp2.sql`、T12 邀请接受、T17 并发授权相关逻辑
- **依据**：第 13 周课件 P12 / 第 14 周课件 P12（T19 须先 spike + ADR-002 再实现）、`spec/mvp2-scope.md` 第 5/8 节、`docs/review/mvp2-task-boundaries.md`

## 1. 背景与问题

MVP2 引入两类并发敏感资源：

1. **一次性邀请与指导关系**：方案 A 规定一名学员同一时刻最多 1 条 `ACTIVE` 指导关系与 1 条 `PENDING` 邀请；两条并发请求同时接受邀请或建关系时，可能产生双活动关系，破坏"一对一负责 + 历史只读归档"（`spec/mvp2-scope.md` 第 4 节）。
2. **进度照片单张授权**：同一 `(photo_id, granted_to_id)` 并发授权可能插入重复授权行，撤销一张时出现歧义，或造成越权泄露。

MVP1 基线为单进程 Spring Boot + H2 文件库（`jdbc:h2:file:...`），无分布式多实例与外接锁服务，因此需要一个与现有栈匹配、不新增依赖的方案。

## 2. 决策：方案 A —— 数据库唯一约束 + 事务守卫

采用**数据库唯一约束作为最终防线**，服务层在同一事务内完成状态判定与状态迁移，捕获唯一约束冲突后统一映射为 HTTP 409：

| 资源 | 守卫列 / 约束 | 活动态写入 | 终态处理 | 冲突响应 |
| --- | --- | --- | --- | --- |
| 一次性邀请 | `invitations.active_student` + `UNIQUE(active_student)`；`token_hash` + `UNIQUE(token_hash)` | `PENDING` 时写 `student_username` | `ACCEPTED / EXPIRED / REVOKED` 时置 `NULL` | 409 `INVITATION_NOT_PENDING` / `INVITATION_CONFLICT` |
| 指导关系 | `coaching_relationships.active_student` + `UNIQUE INDEX uq_coaching_active_student` | `ACTIVE` 时写 `student_id` | `ENDED / REPLACED` 时置 `NULL` | 409 `RELATIONSHIP_ACTIVE_EXISTS` |
| 照片授权 | `photo_grants` + `UNIQUE(photo_id, granted_to_id)` | `GRANTED` 时插入或复用同一行 | `REVOKED` 时更新同一行 `status`、`revoked_at`，不插新行 | 409 `PHOTO_GRANT_CONFLICT` |

**关键设计**：H2 的 `UNIQUE` 允许多个 `NULL`，因此把活动态标记列在终态置 `NULL`——历史行可无限累积且互不冲突，活动行全局唯一。这样无需 H2 部分索引特性，迁移与回滚都保持简单幂等。

**事务边界**（T19 实现须遵守）：
1. 在同一事务内先查当前活动行状态，再执行插入/状态迁移；不依赖"先查后插"的乐观假设。
2. 接受邀请时：校验 `PENDING` 与未过期 → 旧关系同事务置 `REPLACED` 且 `active_student=NULL` → 新关系置 `ACTIVE` 且 `active_student=student_id` → 邀请置 `ACCEPTED` 且 `active_student=NULL`。
3. 捕获 `SQLException` 唯一约束冲突（H2 SQLState `23505` / 错误消息含 `Unique index`）→ 回滚事务 → 返回 409，不产生半条记录。
4. 照片授权撤销后再授权时更新原行（复用唯一键），不新增重复行；逐张独立，撤销一张不影响其他照片。

## 3. 备选方案与否决理由

| 方案 | 做法 | 结论 |
| --- | --- | --- |
| B：应用层悲观锁 | `SELECT ... FOR UPDATE` 锁学员/照片行后判定 | H2 文件库单进程场景收益有限，且需处理锁超时；留作日后多实例扩展 |
| C：乐观锁版本号 | 每行加 `version` 字段，更新时校验 | 演示项目过度设计，且无法防止"首次并发插入" |

## 4. Spike 实测结果（H2 2.2.224，非纸面声明）

隔离验证库 `jdbc:h2:file:.../t19spike`，从 MVP1 基线快照恢复后执行 `002_mvp2.sql`（连续两次均 `EXIT=0`，幂等），再用 `ConcurrencySpike.java` 发起 2 线程同时竞争：

| 场景 | 成功提交 | 唯一约束冲突 | 其他异常 |
| --- | --- | --- | --- |
| 并发接受邀请（同 `active_student`） | 1 | 1 | 0 |
| 并发建立 `ACTIVE` 关系（同 `active_student`） | 1 | 1 | 0 |
| 并发照片授权（同 `photo_id + granted_to_id`） | 1 | 1 | 0 |

补充验证：
- 终态释放后重建：旧关系置 `REPLACED` 且 `active_student=NULL` 后，新教练 `ACTIVE` 关系插入成功；照片授权置 `REVOKED` 后，对其他教练重新授权成功 → **PASS**。
- 兼容检查：8 张 MVP1 表旧数据可读、11 张新表建成、既有表新增列均为 `NULL` → **PASS**。
- 回滚：`002_mvp2_rollback.sql` 执行 `EXIT=0`，`DROP INDEX IF EXISTS uq_coaching_active_student` + 删除 `active_student` 列后，新表 0、新列 0、MVP1 旧数据完整 → **PASS**。

**结论**：`SPIKE_RESULT=PASS`，方案 A 在 MVP1 基线技术栈上成立，解除 T19 的"未定不得硬写"限制。本结论限定于 H2 隔离验证库与双线程场景，不覆盖生产多实例部署。

## 5. 对 T19 的约束与后续

1. T19 实现分支 `spike/issue-88-photo-concurrency` → `feature/issue-88-photos` 按本 ADR 落地，不得自行改用应用层锁或放松唯一约束。
2. 测试须包含并发竞争用例（双线程/事务并发，断言恰好 1 成功 + 1 个 409）与终态释放重建用例。
3. 若后续迁移到 MySQL 8 多实例，唯一约束仍有效，但需补充事务隔离级别与死锁重试策略（新 ADR 覆盖，不改本决策）。
