import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { SCHEMA_V1 } from '../../src/main/db/schema'
import { migrate } from '../../src/main/db/migrate'
import { seed } from '../../src/main/db/seed'
import type { DB } from '../../src/main/db/index'
import { SettingRepository } from '../../src/main/repositories/settingRepository'
import { ReminderRuleService } from '../../src/main/services/reminderRuleService'
import { AppError } from '../../src/shared/errors'
import {
  HHMM_PATTERN,
  MAX_FIRE_TIMES,
  isTimeWithinRange,
  isValidHhmm,
  parseFireTimes,
  parseWeekdayScope,
  serializeWeekdays,
  validateReminderRuleInput
} from '../../src/shared/reminderRule'
import type { ReminderRuleInput } from '../../src/shared/types'

function memoryDb(): DB {
  return new Database(':memory:') as unknown as DB
}

function baseInput(overrides: Partial<ReminderRuleInput> = {}): ReminderRuleInput {
  return {
    weekdays: [1, 2, 3, 4, 5],
    startTime: '00:00',
    endTime: '23:59',
    fireTimes: ['11:30'],
    enabled: true,
    ...overrides
  }
}

describe('共享提醒规则校验与解析', () => {
  it('常量：HH:mm 模式与上限 24', () => {
    expect(HHMM_PATTERN.test('00:00')).toBe(true)
    expect(HHMM_PATTERN.test('23:59')).toBe(true)
    expect(HHMM_PATTERN.test('24:00')).toBe(false)
    expect(MAX_FIRE_TIMES).toBe(24)
    expect(isValidHhmm('09:05')).toBe(true)
    expect(isValidHhmm(905)).toBe(false)
  })

  it('validateReminderRuleInput：通过并规范化星期与时点升序去重', () => {
    const result = validateReminderRuleInput(
      baseInput({
        id: 'rule-1',
        weekdays: [5, 1, 5, 3],
        fireTimes: ['16:30', '09:00']
      })
    )
    expect(result).toEqual({
      ok: true,
      value: {
        id: 'rule-1',
        weekdays: [1, 3, 5],
        startTime: '00:00',
        endTime: '23:59',
        fireTimes: ['09:00', '16:30'],
        enabled: true
      }
    })
  })

  it('validateReminderRuleInput：允许空 fireTimes', () => {
    const result = validateReminderRuleInput(baseInput({ fireTimes: [] }))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.fireTimes).toEqual([])
  })

  it('validateReminderRuleInput：星期为空或非法', () => {
    const empty = validateReminderRuleInput(baseInput({ weekdays: [] }))
    expect(empty).toEqual({ ok: false, message: '请至少选择一个适用星期' })

    const invalid = validateReminderRuleInput(baseInput({ weekdays: [0, 1] }))
    expect(invalid).toEqual({ ok: false, message: '适用星期必须为 1-7 的整数' })

    const decimal = validateReminderRuleInput(baseInput({ weekdays: [1.5] }))
    expect(decimal).toEqual({ ok: false, message: '适用星期必须为 1-7 的整数' })
  })

  it('validateReminderRuleInput：时间格式非法', () => {
    expect(validateReminderRuleInput(baseInput({ startTime: '9:00' }))).toEqual({
      ok: false,
      message: '时间格式应为 HH:mm'
    })
    expect(validateReminderRuleInput(baseInput({ endTime: '24:00' }))).toEqual({
      ok: false,
      message: '时间格式应为 HH:mm'
    })
    expect(validateReminderRuleInput(baseInput({ fireTimes: ['25:00'] }))).toEqual({
      ok: false,
      message: '时间格式应为 HH:mm'
    })
  })

  it('validateReminderRuleInput：结束时间必须晚于开始时间', () => {
    expect(validateReminderRuleInput(baseInput({ startTime: '18:00', endTime: '18:00' }))).toEqual({
      ok: false,
      message: '生效时间段结束时间必须晚于开始时间'
    })
    expect(validateReminderRuleInput(baseInput({ startTime: '18:00', endTime: '09:00' }))).toEqual({
      ok: false,
      message: '生效时间段结束时间必须晚于开始时间'
    })
  })

  it('validateReminderRuleInput：时点重复与超过 24 个', () => {
    expect(validateReminderRuleInput(baseInput({ fireTimes: ['09:00', '09:00'] }))).toEqual({
      ok: false,
      message: '提醒时点不能重复'
    })

    const many: string[] = []
    for (let hour = 0; hour < 24; hour += 1) {
      many.push(`${String(hour).padStart(2, '0')}:00`)
    }
    expect(validateReminderRuleInput(baseInput({ fireTimes: many })).ok).toBe(true)
    expect(validateReminderRuleInput(baseInput({ fireTimes: [...many, '23:59'] }))).toEqual({
      ok: false,
      message: '每条规则最多设置 24 个提醒时点'
    })
  })

  it('validateReminderRuleInput：enabled 必须布尔', () => {
    const input = { ...baseInput(), enabled: 'yes' } as unknown as ReminderRuleInput
    expect(validateReminderRuleInput(input)).toEqual({ ok: false, message: '启用状态必须为布尔值' })
  })

  it('parseWeekdayScope 兼容 MON_FRI/FRI/数字 CSV 并容错非法 token', () => {
    expect(parseWeekdayScope('MON_FRI')).toEqual([1, 2, 3, 4, 5])
    expect(parseWeekdayScope('FRI')).toEqual([5])
    expect(parseWeekdayScope('5,1,5,2,9,x')).toEqual([1, 2, 5])
    expect(parseWeekdayScope('')).toEqual([])
  })

  it('serializeWeekdays 升序去重并过滤非法值', () => {
    expect(serializeWeekdays([5, 1, 5, 3])).toBe('1,3,5')
    expect(serializeWeekdays([0, 8, 2.5, 2])).toBe('2')
  })

  it('parseFireTimes 容错脏数据并返回升序唯一合法时点', () => {
    expect(parseFireTimes('["16:30","09:00","16:30","bad","24:00",123]')).toEqual(['09:00', '16:30'])
    expect(parseFireTimes('not-json')).toEqual([])
    expect(parseFireTimes('{"a":1}')).toEqual([])
    expect(parseFireTimes('')).toEqual([])
  })

  it('isTimeWithinRange 闭区间判定', () => {
    expect(isTimeWithinRange('09:00', '09:00', '18:00')).toBe(true)
    expect(isTimeWithinRange('18:00', '09:00', '18:00')).toBe(true)
    expect(isTimeWithinRange('12:00', '09:00', '18:00')).toBe(true)
    expect(isTimeWithinRange('08:59', '09:00', '18:00')).toBe(false)
    expect(isTimeWithinRange('18:01', '09:00', '18:00')).toBe(false)
    expect(isTimeWithinRange('10:00', '18:00', '09:00')).toBe(false)
    expect(isTimeWithinRange('bad', '09:00', '18:00')).toBe(false)
  })
})

describe('schema v2 迁移、seed 与 SettingRepository', () => {
  it('全新库 v1→v4：列齐全、schema_version=4、seed 默认三行正确', () => {
    const db = memoryDb()
    migrate(db)
    expect(new SettingRepository(db).get('schema_version')).toBe('4')

    const columns = (db.prepare('PRAGMA table_info(reminder_setting)').all() as { name: string }[]).map(
      (col) => col.name
    )
    expect(columns).toEqual(
      expect.arrayContaining(['id', 'kind', 'fire_time', 'weekday_scope', 'enabled', 'fire_times', 'start_time', 'end_time'])
    )

    seed(db)
    const repo = new SettingRepository(db)
    const rows = repo.listReminderSettings()
    expect(rows).toHaveLength(3)
    const byId = new Map(rows.map((row) => [row.id, row]))
    expect(byId.get('reminder_1130')).toMatchObject({
      kind: 'reminder',
      fire_time: '11:30',
      weekday_scope: '1,2,3,4,5',
      fire_times: '["11:30"]',
      start_time: '00:00',
      end_time: '23:59',
      enabled: 1
    })
    expect(byId.get('reminder_1630')).toMatchObject({
      kind: 'reminder',
      fire_time: '16:30',
      weekday_scope: '1,2,3,4,5',
      fire_times: '["16:30"]',
      start_time: '00:00',
      end_time: '23:59'
    })
    expect(byId.get('summary_fri_1630')).toMatchObject({
      kind: 'summary',
      fire_time: '16:30',
      weekday_scope: '5',
      fire_times: '[]',
      start_time: '00:00',
      end_time: '23:59'
    })
  })

  it('seed 幂等：重复启动不覆盖已改规则、不复活已删默认规则', () => {
    const db = memoryDb()
    migrate(db)
    seed(db)
    const repo = new SettingRepository(db)
    repo.updateReminderRule({
      id: 'reminder_1130',
      fire_time: '10:00',
      weekday_scope: '1,2',
      fire_times: '["10:00","15:00"]',
      start_time: '08:00',
      end_time: '20:00',
      enabled: 0
    })
    expect(repo.deleteReminderRule('reminder_1630')).toBe(1)

    seed(db)
    const rows = repo.listReminderSettings()
    expect(rows).toHaveLength(2)
    expect(repo.getReminderSetting('reminder_1630')).toBeNull()
    expect(repo.getReminderSetting('reminder_1130')).toMatchObject({
      fire_time: '10:00',
      weekday_scope: '1,2',
      fire_times: '["10:00","15:00"]',
      start_time: '08:00',
      end_time: '20:00',
      enabled: 0
    })
  })

  it('已有 v1 库仅执行后续迁移：旧 weekday_scope 改写、fire_times 回填、重复迁移安全', () => {
    const db = memoryDb()
    db.exec(SCHEMA_V1)
    db.prepare("INSERT INTO app_setting(key, value, updated_at) VALUES('schema_version', '1', 1)").run()
    db.prepare("INSERT INTO app_setting(key, value, updated_at) VALUES('reminders_enabled', '1', 1)").run()
    const insert = db.prepare(
      'INSERT INTO reminder_setting(id, kind, fire_time, weekday_scope, enabled) VALUES(?, ?, ?, ?, 1)'
    )
    insert.run('reminder_1130', 'reminder', '11:30', 'MON_FRI')
    insert.run('reminder_1630', 'reminder', '16:30', 'MON_FRI')
    insert.run('summary_fri_1630', 'summary', '16:30', 'FRI')
    insert.run('custom_sat', 'reminder', '09:15', '6')
    insert.run('custom_summary', 'summary', '17:00', 'FRI')

    migrate(db)
    const repo = new SettingRepository(db)
    expect(repo.get('schema_version')).toBe('4')
    expect(repo.getReminderSetting('reminder_1130')).toMatchObject({
      weekday_scope: '1,2,3,4,5',
      fire_times: '["11:30"]',
      start_time: '00:00',
      end_time: '23:59'
    })
    expect(repo.getReminderSetting('reminder_1630')).toMatchObject({
      weekday_scope: '1,2,3,4,5',
      fire_times: '["16:30"]'
    })
    expect(repo.getReminderSetting('summary_fri_1630')).toMatchObject({
      weekday_scope: '5',
      fire_time: '16:30',
      fire_times: '[]'
    })
    expect(repo.getReminderSetting('custom_sat')).toMatchObject({
      weekday_scope: '6',
      fire_times: '["09:15"]'
    })
    expect(repo.getReminderSetting('custom_summary')).toMatchObject({ fire_times: '[]' })

    // 重复启动不重复迁移、不报错
    expect(() => migrate(db)).not.toThrow()
    expect(repo.get('schema_version')).toBe('4')
    expect(repo.listReminderSettings()).toHaveLength(5)
  })

  it('迁移失败事务回滚，schema_version 保持 1', () => {
    const db = memoryDb()
    db.exec(SCHEMA_V1)
    db.prepare("INSERT INTO app_setting(key, value, updated_at) VALUES('schema_version', '1', 1)").run()
    // 人为制造 v2 第一条 ALTER 冲突
    db.exec("ALTER TABLE reminder_setting ADD COLUMN fire_times TEXT NOT NULL DEFAULT '[]'")
    expect(() => migrate(db)).toThrow()
    const row = db.prepare("SELECT value FROM app_setting WHERE key = 'schema_version'").get() as { value: string }
    expect(row.value).toBe('1')
    const columns = (db.prepare('PRAGMA table_info(reminder_setting)').all() as { name: string }[]).map(
      (col) => col.name
    )
    expect(columns).not.toContain('start_time')
  })

  it('SettingRepository 规则 CRUD 与 kind 约束', () => {
    const db = memoryDb()
    migrate(db)
    seed(db)
    const repo = new SettingRepository(db)

    repo.insertReminderRule({
      id: 'rule_new',
      fire_time: '09:00',
      weekday_scope: '1,2',
      fire_times: '["09:00","14:00"]',
      start_time: '08:00',
      end_time: '18:00',
      enabled: 1
    })
    const ruleRows = repo.listReminderRuleRows()
    expect(ruleRows.map((row) => row.id)).toEqual(['rule_new', 'reminder_1130', 'reminder_1630'])
    expect(ruleRows.every((row) => row.kind === 'reminder')).toBe(true)

    expect(repo.updateReminderRule({
      id: 'rule_new',
      fire_time: '10:00',
      weekday_scope: '2,3',
      fire_times: '["10:00"]',
      start_time: '09:00',
      end_time: '17:00',
      enabled: 0
    })).toBe(1)
    expect(repo.getReminderSetting('rule_new')).toMatchObject({
      fire_time: '10:00',
      weekday_scope: '2,3',
      fire_times: '["10:00"]',
      start_time: '09:00',
      end_time: '17:00',
      enabled: 0
    })

    // 更新/删除不存在的规则与 summary 行均不生效
    expect(repo.updateReminderRule({
      id: 'summary_fri_1630',
      fire_time: '10:00',
      weekday_scope: '1',
      fire_times: '[]',
      start_time: '00:00',
      end_time: '23:59',
      enabled: 0
    })).toBe(0)
    expect(repo.getReminderSetting('summary_fri_1630')).toMatchObject({ fire_time: '16:30', enabled: 1 })
    expect(repo.deleteReminderRule('summary_fri_1630')).toBe(0)
    expect(repo.getReminderSetting('summary_fri_1630')).not.toBeNull()
    expect(repo.updateReminderRule({
      id: 'missing_rule',
      fire_time: '10:00',
      weekday_scope: '1',
      fire_times: '[]',
      start_time: '00:00',
      end_time: '23:59',
      enabled: 1
    })).toBe(0)
    expect(repo.deleteReminderRule('missing_rule')).toBe(0)

    expect(repo.deleteReminderRule('rule_new')).toBe(1)
    expect(repo.getReminderSetting('rule_new')).toBeNull()
  })

  it('deleteFiredBefore 兼容新旧幂等键清理', () => {
    const db = memoryDb()
    migrate(db)
    const repo = new SettingRepository(db)
    repo.set('fired:2026-01-01:11:30:r1', '1')
    repo.set('fired:2026-01-01:11:30', '1')
    repo.set('fired:2026-01-01:summary', '1')
    repo.set('fired:2026-03-01:11:30:r1', '1')
    repo.set('fired:2026-03-01:11:30', '1')
    repo.set('widget_shortcut', 'CommandOrControl+Alt+W')

    const removed = repo.deleteFiredBefore('2026-02-01')
    expect(removed).toBe(3)
    expect(repo.get('fired:2026-01-01:11:30:r1')).toBeNull()
    expect(repo.get('fired:2026-01-01:11:30')).toBeNull()
    expect(repo.get('fired:2026-01-01:summary')).toBeNull()
    expect(repo.get('fired:2026-03-01:11:30:r1')).toBe('1')
    expect(repo.get('fired:2026-03-01:11:30')).toBe('1')
    expect(repo.get('widget_shortcut')).toBe('CommandOrControl+Alt+W')
  })
})

describe('ReminderRuleService', () => {
  function setup() {
    const db = memoryDb()
    migrate(db)
    seed(db)
    const repo = new SettingRepository(db)
    const service = new ReminderRuleService(repo)
    return { db, repo, service }
  }

  it('list 只返回 reminder 行并映射 DTO', () => {
    const { service } = setup()
    const rules = service.list()
    expect(rules.map((rule) => rule.id)).toEqual(['reminder_1130', 'reminder_1630'])
    expect(rules[0]).toEqual({
      id: 'reminder_1130',
      weekdays: [1, 2, 3, 4, 5],
      startTime: '00:00',
      endTime: '23:59',
      fireTimes: ['11:30'],
      enabled: true
    })
  })

  it('save 新增：生成 UUID、规范化并镜像旧列 fire_time', () => {
    const { repo, service } = setup()
    const saved = service.save(
      baseInput({
        weekdays: [5, 1, 5],
        startTime: '08:00',
        endTime: '20:00',
        fireTimes: ['16:30', '09:00'],
        enabled: false
      })
    )
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(saved.weekdays).toEqual([1, 5])
    expect(saved.fireTimes).toEqual(['09:00', '16:30'])
    const row = repo.getReminderSetting(saved.id)
    expect(row).toMatchObject({
      kind: 'reminder',
      fire_time: '09:00',
      weekday_scope: '1,5',
      fire_times: '["09:00","16:30"]',
      start_time: '08:00',
      end_time: '20:00',
      enabled: 0
    })
  })

  it('save 新增允许空时点：fire_time 镜像为空串', () => {
    const { repo, service } = setup()
    const saved = service.save(baseInput({ fireTimes: [], enabled: true }))
    expect(saved.fireTimes).toEqual([])
    expect(repo.getReminderSetting(saved.id)?.fire_time).toBe('')
    expect(repo.getReminderSetting(saved.id)?.fire_times).toBe('[]')
  })

  it('save 更新：存在则更新，不存在或 summary 行抛 ERR_NOT_FOUND_001', () => {
    const { service } = setup()
    const updated = service.save(
      baseInput({
        id: 'reminder_1130',
        weekdays: [2, 4],
        startTime: '09:00',
        endTime: '18:00',
        fireTimes: ['10:00'],
        enabled: false
      })
    )
    expect(updated).toEqual({
      id: 'reminder_1130',
      weekdays: [2, 4],
      startTime: '09:00',
      endTime: '18:00',
      fireTimes: ['10:00'],
      enabled: false
    })

    for (const id of ['missing_rule', 'summary_fri_1630']) {
      try {
        service.save(baseInput({ id }))
        throw new Error('应当抛出异常')
      } catch (error) {
        expect(error).toBeInstanceOf(AppError)
        expect((error as AppError).code).toBe('ERR_NOT_FOUND_001')
        expect((error as AppError).message).toBe('提醒规则不存在')
      }
    }
  })

  it('save 校验失败抛 ERR_VALIDATION_001 且带具体文案', () => {
    const { service } = setup()
    try {
      service.save(baseInput({ weekdays: [] }))
      throw new Error('应当抛出异常')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe('ERR_VALIDATION_001')
      expect((error as AppError).message).toBe('请至少选择一个适用星期')
    }
  })

  it('delete：仅删除 reminder 行，不存在或 summary 抛 ERR_NOT_FOUND_001', () => {
    const { repo, service } = setup()
    expect(service.delete({ id: 'reminder_1630' })).toEqual({ id: 'reminder_1630', deleted: true })
    expect(repo.getReminderSetting('reminder_1630')).toBeNull()

    for (const id of ['reminder_1630', 'summary_fri_1630']) {
      try {
        service.delete({ id })
        throw new Error('应当抛出异常')
      } catch (error) {
        expect(error).toBeInstanceOf(AppError)
        expect((error as AppError).code).toBe('ERR_NOT_FOUND_001')
        expect((error as AppError).message).toBe('提醒规则不存在')
      }
    }
  })
})
