-- 周报便签 schema v1
-- 目标库：运行期 app.getPath('userData')/data/weekly.db（WAL、foreign_keys=ON）
-- 本脚本仅作交付记录与本地核对用；执行前需用户同意，运行期由 src/main/db/migrate.ts 自动建表。
-- 验证方式：用 better-sqlite3 在本地临时空库中顺序执行本脚本（不触碰用户数据）。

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
