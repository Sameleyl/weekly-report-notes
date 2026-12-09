import { describe, expect, it } from 'vitest'
import { planTick, type ReminderSlot } from '../../src/main/services/schedulerLogic'
import { formatLocalDate } from '../../src/main/utils/dateWeek'

const slots: ReminderSlot[] = [
  { id: 'reminder_1130', kind: 'reminder', fireTime: '11:30', weekdayScope: 'MON_FRI', enabled: true },
  { id: 'reminder_1630', kind: 'reminder', fireTime: '16:30', weekdayScope: 'MON_FRI', enabled: true },
  { id: 'summary_fri_1630', kind: 'summary', fireTime: '16:30', weekdayScope: 'FRI', enabled: true }
]

function plan(now: Date, overrides: Partial<Parameters<typeof planTick>[0]> = {}) {
  return planTick({
    now,
    slots,
    isNonWorkday: false,
    remindersEnabled: true,
    hasFired: () => false,
    ...overrides
  })
}

describe('Scheduler tick 判定', () => {
  const wednesday1130 = new Date(2024, 0, 3, 11, 30, 0) // 周三
  const wednesday1131 = new Date(2024, 0, 3, 11, 31, 0)
  const friday1630 = new Date(2024, 0, 5, 16, 30, 0) // 周五

  it('命中 11:30 触发提醒', () => {
    const result = plan(wednesday1130)
    expect(result.fireReminder).toBe(true)
    expect(result.fireSummary).toBe(false)
    expect(result.reminderKey).toBe(`fired:${formatLocalDate(wednesday1130)}:11:30`)
  })

  it('同一分钟重复 tick 只触发一次（幂等键已消费）', () => {
    const key = `fired:${formatLocalDate(wednesday1130)}:11:30`
    const result = plan(wednesday1130, { hasFired: (candidate) => candidate === key })
    expect(result.fireReminder).toBe(false)
  })

  it('分钟不命中不触发（恢复运行不补发）', () => {
    const result = plan(wednesday1131)
    expect(result.fireReminder).toBe(false)
    expect(result.fireSummary).toBe(false)
  })

  it('周末/节假日不触发', () => {
    const saturday = new Date(2024, 0, 6, 11, 30, 0)
    expect(plan(saturday, { isNonWorkday: true }).fireReminder).toBe(false)
    expect(plan(wednesday1130, { isNonWorkday: true }).fireReminder).toBe(false)
  })

  it('提醒总开关关闭不触发', () => {
    expect(plan(wednesday1130, { remindersEnabled: false }).fireReminder).toBe(false)
    expect(plan(friday1630, { remindersEnabled: false }).fireSummary).toBe(false)
  })

  it('周五 16:30 先提醒且生成汇总；汇总幂等', () => {
    const both = plan(friday1630)
    expect(both.fireReminder).toBe(true)
    expect(both.fireSummary).toBe(true)
    expect(both.summaryKey).toBe(`fired:${formatLocalDate(friday1630)}:summary`)

    const summaryFired = plan(friday1630, {
      hasFired: (key) => key === `fired:${formatLocalDate(friday1630)}:summary`
    })
    expect(summaryFired.fireReminder).toBe(true)
    expect(summaryFired.fireSummary).toBe(false)
  })
})
