import type { DB } from '../db/index'

export interface ReminderSettingRow {
  id: string
  kind: 'reminder' | 'summary'
  fire_time: string
  weekday_scope: string
  enabled: number
}

export class SettingRepository {
  private readonly getStmt
  private readonly setStmt
  private readonly deleteFiredStmt
  private readonly listRemindersStmt

  constructor(db: DB) {
    this.getStmt = db.prepare('SELECT value FROM app_setting WHERE key = ?')
    this.setStmt = db.prepare(
      `INSERT INTO app_setting(key, value, updated_at) VALUES(?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    this.deleteFiredStmt = db.prepare(
      "DELETE FROM app_setting WHERE key LIKE 'fired:%' AND substr(key, 7, 10) < ?"
    )
    this.listRemindersStmt = db.prepare('SELECT * FROM reminder_setting ORDER BY fire_time ASC, id ASC')
  }

  get(key: string): string | null {
    const row = this.getStmt.get(key) as { value: string } | undefined
    return row ? row.value : null
  }

  set(key: string, value: string, now: number = Date.now()): void {
    this.setStmt.run(key, value, now)
  }

  /** 清理早于 cutoff（YYYY-MM-DD）的 fired 幂等键；不触碰其他键。 */
  deleteFiredBefore(cutoffDate: string): number {
    return this.deleteFiredStmt.run(cutoffDate).changes
  }

  listReminderSettings(): ReminderSettingRow[] {
    return this.listRemindersStmt.all() as ReminderSettingRow[]
  }
}
