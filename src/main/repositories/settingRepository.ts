import type { DB } from '../db/index'

export interface ReminderSettingRow {
  id: string
  kind: 'reminder' | 'summary'
  fire_time: string
  weekday_scope: string
  enabled: number
  fire_times: string
  start_time: string
  end_time: string
}

export interface ReminderRuleWriteRow {
  id: string
  fire_time: string
  weekday_scope: string
  fire_times: string
  start_time: string
  end_time: string
  enabled: number
}

export class SettingRepository {
  private readonly getStmt
  private readonly setStmt
  private readonly deleteStmt
  private readonly deleteFiredStmt
  private readonly listRemindersStmt
  private readonly listRuleRowsStmt
  private readonly getReminderStmt
  private readonly insertRuleStmt
  private readonly updateRuleStmt
  private readonly deleteRuleStmt

  constructor(db: DB) {
    this.getStmt = db.prepare('SELECT value FROM app_setting WHERE key = ?')
    this.setStmt = db.prepare(
      `INSERT INTO app_setting(key, value, updated_at) VALUES(?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    this.deleteStmt = db.prepare('DELETE FROM app_setting WHERE key = ?')
    this.deleteFiredStmt = db.prepare(
      "DELETE FROM app_setting WHERE key LIKE 'fired:%' AND substr(key, 7, 10) < ?"
    )
    this.listRemindersStmt = db.prepare('SELECT * FROM reminder_setting ORDER BY fire_time ASC, id ASC')
    this.listRuleRowsStmt = db.prepare(
      "SELECT * FROM reminder_setting WHERE kind = 'reminder' ORDER BY fire_time ASC, id ASC"
    )
    this.getReminderStmt = db.prepare('SELECT * FROM reminder_setting WHERE id = ?')
    this.insertRuleStmt = db.prepare(
      `INSERT INTO reminder_setting
         (id, kind, fire_time, weekday_scope, enabled, fire_times, start_time, end_time)
       VALUES(?, 'reminder', ?, ?, ?, ?, ?, ?)`
    )
    this.updateRuleStmt = db.prepare(
      `UPDATE reminder_setting
       SET fire_time = ?, weekday_scope = ?, fire_times = ?, start_time = ?, end_time = ?, enabled = ?
       WHERE id = ? AND kind = 'reminder'`
    )
    this.deleteRuleStmt = db.prepare("DELETE FROM reminder_setting WHERE id = ? AND kind = 'reminder'")
  }

  get(key: string): string | null {
    const row = this.getStmt.get(key) as { value: string } | undefined
    return row ? row.value : null
  }

  set(key: string, value: string, now: number = Date.now()): void {
    this.setStmt.run(key, value, now)
  }

  /** 删除指定 key，返回受影响行数；仅删除指定 key。 */
  delete(key: string): number {
    return this.deleteStmt.run(key).changes
  }

  /** 清理早于 cutoff（YYYY-MM-DD）的 fired 幂等键；不触碰其他键。 */
  deleteFiredBefore(cutoffDate: string): number {
    return this.deleteFiredStmt.run(cutoffDate).changes
  }

  listReminderSettings(): ReminderSettingRow[] {
    return this.listRemindersStmt.all() as ReminderSettingRow[]
  }

  /** 待办提醒规则列表（仅 kind='reminder'，按最早时点与 id 升序）。 */
  listReminderRuleRows(): ReminderSettingRow[] {
    return this.listRuleRowsStmt.all() as ReminderSettingRow[]
  }

  /** 按 id 查询单行（含 summary 行，由服务层判定 kind）。 */
  getReminderSetting(id: string): ReminderSettingRow | null {
    const row = this.getReminderStmt.get(id) as ReminderSettingRow | undefined
    return row ?? null
  }

  insertReminderRule(row: ReminderRuleWriteRow): void {
    this.insertRuleStmt.run(
      row.id,
      row.fire_time,
      row.weekday_scope,
      row.enabled,
      row.fire_times,
      row.start_time,
      row.end_time
    )
  }

  /** 更新待办提醒规则（仅 kind='reminder'），返回受影响行数。 */
  updateReminderRule(row: ReminderRuleWriteRow): number {
    return this.updateRuleStmt.run(
      row.fire_time,
      row.weekday_scope,
      row.fire_times,
      row.start_time,
      row.end_time,
      row.enabled,
      row.id
    ).changes
  }

  /** 删除待办提醒规则（仅 kind='reminder'），返回受影响行数。 */
  deleteReminderRule(id: string): number {
    return this.deleteRuleStmt.run(id).changes
  }
}
