-- ============================================================================
-- schema-v2.sql — shortcut-pet-reminder-redesign 数据库迁移草案（与 SCHEMA_V2 逐字一致）
--
-- 说明：
-- 1. 本迁移由 src/main/db/migrate.ts 的 migrate() 在应用启动时自动执行（schema_version 1 → 2）；
--    SCHEMA_V1 保持原文不变，全新库按 v1 → v2 顺序执行，既有 v1 库仅执行本段 v2。
-- 2. 执行/发布前须征询用户同意，并核对目标机器旧库的 schema_version 与数据（特别是
--    reminder_setting 的 weekday_scope 旧值 MON_FRI / FRI 与既有 kind='reminder' 行）。
-- 3. 本文件仅为 DDL/迁移草案，不包含真实数据库配置模板或连接串。
-- ============================================================================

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
