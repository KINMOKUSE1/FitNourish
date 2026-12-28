-- FitNourish MVP2 T11 增量迁移（H2 2.x）
-- 依据：docs/architecture/mvp2-migration-plan.md
-- 规则：只新增表与可空列，不删除/重命名任何 MVP1 既有表或列；可重复执行。

-- 唯一性守卫依据：docs/architecture/adr-002-mvp2-concurrency.md（方案 A）
-- active_student 仅在 PENDING / ACTIVE 状态写入，进入终态时置 NULL；
-- H2 的 UNIQUE 允许多个 NULL，因此终态历史行互不冲突，活动行全局唯一。
CREATE TABLE IF NOT EXISTS invitations (
    id VARCHAR(64) PRIMARY KEY,
    coach_id VARCHAR(64) NOT NULL,
    student_username VARCHAR(128) NOT NULL,
    token_hash VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL,
    active_student VARCHAR(128),
    expires_at TIMESTAMP,
    accepted_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invitation_active_student UNIQUE (active_student),
    CONSTRAINT uq_invitation_token_hash UNIQUE (token_hash)
);

CREATE TABLE IF NOT EXISTS body_measurements (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    measured_date DATE,
    weight_kg DECIMAL(6,2),
    height_cm DECIMAL(6,2),
    body_fat_pct DECIMAL(5,2),
    note VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stage_goals (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    goal_text VARCHAR(500),
    target_date DATE,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exercise_library (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    category VARCHAR(64),
    default_sets INTEGER,
    default_reps INTEGER,
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS food_library (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    category VARCHAR(64),
    kcal_per_100g DECIMAL(8,2),
    enabled BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS plan_templates (
    id VARCHAR(64) PRIMARY KEY,
    coach_id VARCHAR(64) NOT NULL,
    type VARCHAR(32) NOT NULL,
    title VARCHAR(200),
    body_json CLOB,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meal_items (
    id VARCHAR(64) PRIMARY KEY,
    advice_id VARCHAR(64) NOT NULL,
    meal_time VARCHAR(32),
    food_name VARCHAR(128),
    amount VARCHAR(64),
    kcal DECIMAL(8,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS progress_photos (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    record_date DATE,
    storage_key VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS photo_grants (
    id VARCHAR(64) PRIMARY KEY,
    photo_id VARCHAR(64) NOT NULL,
    granted_to_id VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    granted_at TIMESTAMP,
    revoked_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_photo_grant_pair UNIQUE (photo_id, granted_to_id)
);

CREATE TABLE IF NOT EXISTS private_messages (
    id VARCHAR(64) PRIMARY KEY,
    student_id VARCHAR(64) NOT NULL,
    coach_id VARCHAR(64) NOT NULL,
    sender_id VARCHAR(64) NOT NULL,
    content CLOB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS unread_markers (
    id VARCHAR(64) PRIMARY KEY,
    account_id VARCHAR(64) NOT NULL,
    message_id VARCHAR(64) NOT NULL,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 既有表增量列：全部可空，旧数据默认 NULL
ALTER TABLE coaching_relationships ADD COLUMN IF NOT EXISTS invitation_id VARCHAR(64);
ALTER TABLE coaching_relationships ADD COLUMN IF NOT EXISTS replace_reason VARCHAR(255);
ALTER TABLE coaching_relationships ADD COLUMN IF NOT EXISTS active_student VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS uq_coaching_active_student ON coaching_relationships(active_student);

ALTER TABLE training_plans ADD COLUMN IF NOT EXISTS superseded_by VARCHAR(64);
ALTER TABLE training_plans ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMP;

ALTER TABLE nutrition_advice ADD COLUMN IF NOT EXISTS superseded_by VARCHAR(64);
ALTER TABLE nutrition_advice ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMP;

ALTER TABLE execution_records ADD COLUMN IF NOT EXISTS photo_id VARCHAR(64);
