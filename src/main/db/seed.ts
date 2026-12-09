import type { DB } from './index'

const DEFAULT_REMINDERS = [
  { id: 'reminder_1130', kind: 'reminder', fireTime: '11:30', weekdayScope: 'MON_FRI' },
  { id: 'reminder_1630', kind: 'reminder', fireTime: '16:30', weekdayScope: 'MON_FRI' },
  { id: 'summary_fri_1630', kind: 'summary', fireTime: '16:30', weekdayScope: 'FRI' }
] as const

/** 种子数据：三行提醒配置 + 默认开关；重复启动幂等。 */
export function seed(db: DB): void {
  const now = Date.now()
  const insertReminder = db.prepare(
    `INSERT OR IGNORE INTO reminder_setting(id, kind, fire_time, weekday_scope, enabled)
     VALUES(?, ?, ?, ?, 1)`
  )
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO app_setting(key, value, updated_at) VALUES(?, ?, ?)`
  )
  const run = db.transaction(() => {
    for (const item of DEFAULT_REMINDERS) {
      insertReminder.run(item.id, item.kind, item.fireTime, item.weekdayScope)
    }
    insertSetting.run('reminders_enabled', '1', now)
    insertSetting.run('schema_version', '1', now)
  })
  run()
}
