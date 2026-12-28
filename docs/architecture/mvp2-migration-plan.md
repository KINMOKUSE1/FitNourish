# T11 MVP2 数据库增量迁移计划（人工评审稿）

> 依据：第 13 周课件 P12 / P13 / P16 / P18 / P20；第 14 周课件 P7 / P8。
> 基线：`main` @ `254413a`，Spring Boot 3.3.5 + H2 文件库（`jdbc:h2:file:./data/fitnourish;AUTO_SERVER=TRUE`，`ddl-auto: update`）。
> 定位：**T11 是纯数据库增量迁移任务，不是业务逻辑**；无业务依赖但必须先于 T12 / T15 / T17。

## 1. 变更清单

### 1.1 新增表（11 张）

| 表 | 用途 | 关键列 |
| --- | --- | --- |
| `invitations` | 一次性邀请 | `id`, `coach_id`, `student_username`, `token_hash`, `status`, `active_student`, `expires_at`, `accepted_at`；`UNIQUE(active_student)`、`UNIQUE(token_hash)` |
| `body_measurements` | 身体测量历史 | `id`, `student_id`, `measured_date`, `weight_kg`, `height_cm`, `body_fat_pct`, `note` |
| `stage_goals` | 阶段目标 | `id`, `student_id`, `goal_text`, `target_date`, `status` |
| `exercise_library` | 公共动作库 | `id`, `name`, `category`, `default_sets`, `default_reps`, `enabled` |
| `food_library` | 公共食物库 | `id`, `name`, `category`, `kcal_per_100g`, `enabled` |
| `plan_templates` | 教练计划模板 | `id`, `coach_id`, `type`, `title`, `body_json`, `status` |
| `meal_items` | 按餐条目 | `id`, `advice_id`, `meal_time`, `food_name`, `amount`, `kcal` |
| `progress_photos` | 进度照片元数据 | `id`, `student_id`, `record_date`, `storage_key` |
| `photo_grants` | 单张照片授权 | `id`, `photo_id`, `granted_to_id`, `status`, `granted_at`, `revoked_at`；`UNIQUE(photo_id, granted_to_id)` |
| `private_messages` | 一对一私聊 | `id`, `student_id`, `coach_id`, `sender_id`, `content`, `created_at` |
| `unread_markers` | 未读标记 | `id`, `account_id`, `message_id`, `read_at` |

### 1.2 既有表增量列（全部可空，旧数据默认 NULL）

| 表 | 新增列 | 默认值 | 兼容说明 |
| --- | --- | --- | --- |
| `coaching_relationships` | `invitation_id VARCHAR(64)`、`replace_reason VARCHAR(255)`、`active_student VARCHAR(64)` | NULL | 旧关系可读，不影响 `ACTIVE / ENDED` 判定；新增 `UNIQUE INDEX uq_coaching_active_student(active_student)`，H2 允许多个 NULL，终态置 NULL 即释放活动唯一性（见 ADR-002） |
| `training_plans` | `superseded_by VARCHAR(64)`、`withdrawn_at TIMESTAMP` | NULL | 旧 `published` 计划内容不变 |
| `nutrition_advice` | `superseded_by VARCHAR(64)`、`withdrawn_at TIMESTAMP` | NULL | 与训练计划对称 |
| `execution_records` | `photo_id VARCHAR(64)` | NULL | 旧记录无照片仍可查、仍计入进度 |

**禁止**：不删除或重命名任何 MVP1 既有表 / 列；不修改 `accounts`、`questions`、`feedbacks`、`training_plan_items` 结构。

## 2. 迁移与回滚脚本

- 迁移脚本：`migrations/002_mvp2.sql`
- 回滚脚本：`migrations/002_mvp2_rollback.sql`
- 脚本使用 `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`，可重复执行；回滚使用 `DROP TABLE IF EXISTS` / `ALTER TABLE ... DROP COLUMN IF EXISTS` / `DROP INDEX IF EXISTS`。
- 活动态唯一约束按 `docs/architecture/adr-002-mvp2-concurrency.md`（方案 A）落地；ADR-002 定案后已补入本迁移脚本并重跑兼容、回滚与并发 spike 验证，详见 `docs/review/t11-migration-execution.md` 第 7 节。

> 与课件的差异：课件示例为 sqlite3 `db.sqlite` + `002_mvp2.sql`；本项目实际数据库是 H2 文件库，脚本语法按 H2 2.x 落地，执行与验证步骤见 `docs/review/t11-migration-execution.md`。

## 3. 执行四步（本地 / 测试环境）

```bash
# 1 备份（H2 文件库：data/fitnourish.mv.db）
cp data/fitnourish.mv.db data/fitnourish.mv.db.bak.mvp1

# 2 执行迁移（H2 Shell / JDBC 运行 migrations/002_mvp2.sql）
java -cp <h2.jar> org.h2.tools.RunScript -url "jdbc:h2:file:./data/fitnourish;AUTO_SERVER=TRUE" -user sa -script migrations/002_mvp2.sql

# 3 兼容与 seed 检查
# 检查旧关系、旧计划、旧执行记录可读；新增可空列为 NULL；演示数据可重置

# 4 MVP1 回归门禁
mvnw.cmd -B test
```

## 4. 回滚验证（二选一，必须验证）

1. **恢复快照**：`cp data/fitnourish.mv.db.bak.mvp1 data/fitnourish.mv.db`
2. **执行回滚脚本**：运行 `migrations/002_mvp2_rollback.sql`

回滚后检查：兼容检查通过、MVP1 冒烟通过（登录 → 计划发布 → 执行记录 → 进度）。

## 5. 人工边界与评审重点

- **人工先写并评审本计划**，Agent 按计划生成 DDL / 迁移 / 回滚 / 验证测试，不得整体丢给 Agent。
- 评审重点：可回滚、是否影响 MVP1 已验收 AC、是否改未批准表 / 字段。
- 已验收库上升级，**不能删库重来**；旧数据兼容；回归失败可用快照或回滚脚本恢复。

## 6. 验收标准与门禁

- 迁移可执行；旧数据兼容；回滚可执行；迁移后 MVP1 回归 AC-1～AC-5 通过。
- 迁移或回归失败 → **T11 阻塞**，不得启动 T12 / T15 / T17。
- 门禁结论记录在 `docs/review/t11-migration-execution.md` 第 6 节（通过 / 阻塞，附证据）。
