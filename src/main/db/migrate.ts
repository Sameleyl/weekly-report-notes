import type { DB } from './index'
import { SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4 } from './schema'

const MIGRATIONS: string[] = [SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4]

function hasTable(db: DB, table: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name?: string } | undefined
  return !!row?.name
}

function readSchemaVersion(db: DB): number {
  const row = db.prepare("SELECT value FROM app_setting WHERE key = 'schema_version'").get() as
    | { value: string }
    | undefined
  const version = Number(row?.value)
  return Number.isInteger(version) && version >= 0 ? version : 1
}

/** 按 schema 版本顺序执行迁移；首次启动创建 6 张表。 */
export function migrate(db: DB): void {
  const initialized = hasTable(db, 'app_setting')
  const current = initialized ? readSchemaVersion(db) : 0
  for (let index = current; index < MIGRATIONS.length; index += 1) {
    const nextVersion = index + 1
    const run = db.transaction(() => {
      db.exec(MIGRATIONS[index])
      db.prepare(
        `INSERT INTO app_setting(key, value, updated_at) VALUES('schema_version', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      ).run(String(nextVersion), Date.now())
    })
    run()
  }
}
