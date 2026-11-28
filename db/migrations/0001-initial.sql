-- 万古恒卷 初始 schema（Task 9 / A9）
-- 通过 Qoder Sites create_database_migration + apply_database_migration 提交（function_backend，accessPolicies: []）。
-- 列名 snake_case；Function 路由映射为 §9 类型 camelCase 字段。
-- dynasties.order 映射为 sort_order 列：平台受限 DDL 拒绝保留字引号标识符（sites_migration_rejected/unsupported_ddl，2026-11-08 实测）。
CREATE TABLE app.dynasties (
  id text PRIMARY KEY,
  name text NOT NULL,
  sort_order integer NOT NULL,
  period text NOT NULL,
  narrative text NOT NULL,
  unlock_condition text NOT NULL
);
CREATE TABLE app.artifacts (
  id text PRIMARY KEY,
  dynasty_id text NOT NULL REFERENCES app.dynasties (id),
  name text NOT NULL,
  model_url text NOT NULL,
  texture_url text,
  cover_url text,
  info_card jsonb NOT NULL,
  has_use_interaction boolean NOT NULL,
  gesture_action jsonb,
  license text NOT NULL
);
CREATE INDEX artifacts_dynasty_id_idx ON app.artifacts (dynasty_id);
CREATE TABLE app.unlock_progress (
  session_id text NOT NULL,
  artifact_id text NOT NULL,
  dynasty_id text NOT NULL,
  viewed boolean NOT NULL DEFAULT false,
  use_success_count integer NOT NULL DEFAULT 0,
  unlocked_at timestamptz,
  PRIMARY KEY (session_id, artifact_id)
);
CREATE TABLE app.interaction_events (
  id text PRIMARY KEY,
  artifact_id text NOT NULL,
  session_id text NOT NULL,
  method text NOT NULL,
  gesture_type text,
  action text NOT NULL,
  success boolean NOT NULL,
  latency_ms integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interaction_events_session_id_idx ON app.interaction_events (session_id);