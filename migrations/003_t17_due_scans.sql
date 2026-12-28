-- FitNourish MVP2 T17 定时扫描幂等落点（H2 2.x）
-- 不修改 T11 的 002_mvp2.sql；幂等键 plan_id + scan_date（D-04 已确认）
CREATE TABLE IF NOT EXISTS plan_due_scans (
    id VARCHAR(64) PRIMARY KEY,
    plan_id VARCHAR(64) NOT NULL,
    scan_date DATE NOT NULL,
    status VARCHAR(32) DEFAULT 'SCANNED',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_plan_due_scan UNIQUE (plan_id, scan_date)
);
