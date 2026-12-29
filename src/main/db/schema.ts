// SQLite schema v1（与 .ai-sdd/artifacts/changes/weekly-todo-reminder/sql/schema-v1.sql 保持一致）
export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS todo (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  status TEXT NOT NULL CHECK (status IN ('open', 'done')),
  todo_date TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  completed_at INTEGER,
  CHECK (
    (status = 'done' AND completed_at IS NOT NULL) OR
    (status = 'open' AND completed_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_todo_date ON todo(todo_date);
CREATE INDEX IF NOT EXISTS idx_todo_status_date ON todo(status, todo_date);

CREATE TABLE IF NOT EXISTS weekly_summary (
  id TEXT PRIMARY KEY,
  week_start TEXT NOT NULL UNIQUE,
  week_end TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  generation_type TEXT NOT NULL CHECK (generation_type IN ('auto', 'manual')),
  generated_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_summary_item (
  id TEXT PRIMARY KEY,
  summary_id TEXT NOT NULL REFERENCES weekly_summary(id) ON DELETE CASCADE,
  todo_id TEXT NOT NULL REFERENCES todo(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'done')),
  completed_at INTEGER,
  sort_order INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wsi_summary ON weekly_summary_item(summary_id, status, sort_order);
CREATE INDEX IF NOT EXISTS idx_wsi_todo ON weekly_summary_item(todo_id);

CREATE TABLE IF NOT EXISTS reminder_setting (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('reminder', 'summary')),
  fire_time TEXT NOT NULL,
  weekday_scope TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS app_setting (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS holiday (
  date TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  source TEXT NOT NULL,
  imported_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_holiday_year ON holiday(year);
`

// SQLite schema v3：每日日报表（周汇总改为根据历史日报生成）
export const SCHEMA_V3 = `
CREATE TABLE IF NOT EXISTS daily_report (
  report_date TEXT PRIMARY KEY,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`

// SQLite schema v2：提醒规则可配置（新增列 + 旧值兼容改写 + fire_times 回填）
export const SCHEMA_V2 = `
ALTER TABLE reminder_setting ADD COLUMN fire_times TEXT NOT NULL DEFAULT '[]';
ALTER TABLE reminder_setting ADD COLUMN start_time TEXT NOT NULL DEFAULT '00:00';
ALTER TABLE reminder_setting ADD COLUMN end_time TEXT NOT NULL DEFAULT '23:59';

UPDATE reminder_setting
SET weekday_scope = CASE weekday_scope
  WHEN 'MON_FRI' THEN '1,2,3,4,5'
  WHEN 'FRI' THEN '5'
  ELSE weekday_scope
END
WHERE weekday_scope IN ('MON_FRI', 'FRI');

UPDATE reminder_setting
SET fire_times = '["' || fire_time || '"]'
WHERE kind = 'reminder' AND (fire_times IS NULL OR fire_times = '[]' OR fire_times = '');
`

// v4: coding-agent receipts and reviewable drafts; never overwrite manually saved reports.
export const SCHEMA_V4 = `
CREATE TABLE IF NOT EXISTS agent_work_log (
  id TEXT PRIMARY KEY,
  report_date TEXT NOT NULL,
  source TEXT NOT NULL,
  project TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(report_date, source, project, content)
);
CREATE INDEX IF NOT EXISTS idx_agent_work_date ON agent_work_log(report_date);
CREATE TABLE IF NOT EXISTS agent_daily_draft (
  report_date TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  revision TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`
