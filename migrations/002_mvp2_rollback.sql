-- FitNourish MVP2 T11 回滚脚本（H2 2.x）
-- 依据：docs/architecture/mvp2-migration-plan.md
-- 顺序：先删增量列，再删新增表；不触碰任何 MVP1 既有表主体。

ALTER TABLE execution_records DROP COLUMN IF EXISTS photo_id;

ALTER TABLE nutrition_advice DROP COLUMN IF EXISTS withdrawn_at;
ALTER TABLE nutrition_advice DROP COLUMN IF EXISTS superseded_by;

ALTER TABLE training_plans DROP COLUMN IF EXISTS withdrawn_at;
ALTER TABLE training_plans DROP COLUMN IF EXISTS superseded_by;

DROP INDEX IF EXISTS uq_coaching_active_student;
ALTER TABLE coaching_relationships DROP COLUMN IF EXISTS active_student;
ALTER TABLE coaching_relationships DROP COLUMN IF EXISTS replace_reason;
ALTER TABLE coaching_relationships DROP COLUMN IF EXISTS invitation_id;

DROP TABLE IF EXISTS unread_markers;
DROP TABLE IF EXISTS private_messages;
DROP TABLE IF EXISTS photo_grants;
DROP TABLE IF EXISTS progress_photos;
DROP TABLE IF EXISTS meal_items;
DROP TABLE IF EXISTS plan_templates;
DROP TABLE IF EXISTS food_library;
DROP TABLE IF EXISTS exercise_library;
DROP TABLE IF EXISTS stage_goals;
DROP TABLE IF EXISTS body_measurements;
DROP TABLE IF EXISTS invitations;
