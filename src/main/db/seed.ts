import type { DB } from './index'

const DEFAULT_REMINDERS = [
  {
    id: 'reminder_1130',
    kind: 'reminder',
    fireTime: '11:30',
    weekdayScope: '1,2,3,4,5',
    fireTimes: '["11:30"]',
    startTime: '00:00',
    endTime: '23:59'
  },
  {
    id: 'reminder_1630',
    kind: 'reminder',
    fireTime: '16:30',
    weekdayScope: '1,2,3,4,5',
    fireTimes: '["16:30"]',
    startTime: '00:00',
    endTime: '23:59'
  },
  {
    id: 'summary_fri_1630',
    kind: 'summary',
    fireTime: '16:30',
    weekdayScope: '5',
    fireTimes: '[]',
    startTime: '00:00',
    endTime: '23:59'
  }
] as const

const DEFAULT_SEED_MARKER = 'reminder_defaults_seeded'

/**
 * 种子数据：三行提醒配置 + 默认开关；重复启动幂等。
 * - 仅首次初始化（未写过种子且无既有 reminders_enabled）时插入默认规则；
 * - 用户已修改或删除默认规则后，后续启动不再补插，避免覆盖/复活用户配置；
 * - INSERT OR IGNORE 保证即便重放也不覆盖既有 id 行。
 */
export function seed(db: DB): void {
  const now = Date.now()
  const insertReminder = db.prepare(
    `INSERT OR IGNORE INTO reminder_setting
       (id, kind, fire_time, weekday_scope, enabled, fire_times, start_time, end_time)
     VALUES(?, ?, ?, ?, 1, ?, ?, ?)`
  )
  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO app_setting(key, value, updated_at) VALUES(?, ?, ?)`
  )
  const readSetting = db.prepare('SELECT value FROM app_setting WHERE key = ?')
  const run = db.transaction(() => {
    const seededMarker = readSetting.get(DEFAULT_SEED_MARKER) as { value: string } | undefined
    const legacySeeded = readSetting.get('reminders_enabled') as { value: string } | undefined
    if (!seededMarker && !legacySeeded) {
      for (const item of DEFAULT_REMINDERS) {
        insertReminder.run(
          item.id,
          item.kind,
          item.fireTime,
          item.weekdayScope,
          item.fireTimes,
          item.startTime,
          item.endTime
        )
      }
    }
    insertSetting.run('reminders_enabled', '1', now)
    insertSetting.run(DEFAULT_SEED_MARKER, '1', now)
  })
  run()
}
