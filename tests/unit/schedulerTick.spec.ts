import { describe, expect, it } from 'vitest'
import { planTick, type ReminderSlot } from '../../src/main/services/schedulerLogic'
import { formatLocalDate } from '../../src/shared/dateWeek'

function reminderSlot(overrides: Partial<ReminderSlot> = {}): ReminderSlot {
  return {
    id: 'reminder_1130',
    kind: 'reminder',
    fireTimes: ['11:30'],
    weekdays: [1, 2, 3, 4, 5],
    startTime: '00:00',
    endTime: '23:59',
    enabled: true,
    ...overrides
  }
}

function summarySlot(overrides: Partial<ReminderSlot> = {}): ReminderSlot {
  return {
    id: 'summary_fri_1630',
    kind: 'summary',
    fireTimes: ['16:30'],
    weekdays: [5],
    startTime: '00:00',
    endTime: '23:59',
    enabled: true,
    ...overrides
  }
}

const defaultSlots: ReminderSlot[] = [
  reminderSlot(),
  reminderSlot({ id: 'reminder_1630', fireTimes: ['16:30'] }),
  summarySlot()
]

function plan(
  now: Date,
  overrides: Partial<{ slots: ReminderSlot[]; isHoliday: boolean; remindersEnabled: boolean; hasFired: (key: string) => boolean }> = {}
) {
  return planTick({
    now,
    slots: defaultSlots,
    isHoliday: false,
    remindersEnabled: true,
    hasFired: () => false,
    ...overrides
  })
}

describe('Scheduler tick 判定（多条件规则）', () => {
  const wednesday1130 = new Date(2024, 0, 3, 11, 30, 0) // 周三
  const wednesday1131 = new Date(2024, 0, 3, 11, 31, 0)
  const friday1630 = new Date(2024, 0, 5, 16, 30, 0) // 周五
  const saturday1000 = new Date(2024, 0, 6, 10, 0, 0) // 周六
  const sunday1000 = new Date(2024, 0, 7, 10, 0, 0) // 周日

  it('默认 11:30 命中触发提醒并生成按规则幂等键', () => {
    const result = plan(wednesday1130)
    expect(result.fireReminder).toBe(true)
    expect(result.fireSummary).toBe(false)
    expect(result.reminderRuleIds).toEqual(['reminder_1130'])
    expect(result.reminderKeys).toEqual([`fired:${formatLocalDate(wednesday1130)}:11:30:reminder_1130`])
  })

  it('同一规则同一分钟重复 tick 只触发一次（幂等键已消费）', () => {
    const key = `fired:${formatLocalDate(wednesday1130)}:11:30:reminder_1130`
    const result = plan(wednesday1130, { hasFired: (candidate) => candidate === key })
    expect(result.fireReminder).toBe(false)
  })

  it('分钟不命中不触发（恢复运行不补发）', () => {
    const result = plan(wednesday1131)
    expect(result.fireReminder).toBe(false)
    expect(result.fireSummary).toBe(false)
  })

  it('自定义周六/周日星期在非节假日触发', () => {
    const weekendSlots = [
      reminderSlot({
        id: 'weekend_rule',
        fireTimes: ['10:00'],
        weekdays: [6, 7],
        startTime: '09:00',
        endTime: '18:00'
      })
    ]
    expect(plan(saturday1000, { slots: weekendSlots }).fireReminder).toBe(true)
    expect(plan(sunday1000, { slots: weekendSlots }).fireReminder).toBe(true)
  })

  it('周末未勾选星期不触发', () => {
    const weekdayOnly = [reminderSlot({ fireTimes: ['10:00'] })]
    expect(plan(saturday1000, { slots: weekdayOnly }).fireReminder).toBe(false)
  })

  it('法定节假日即使勾选星期也不触发提醒与汇总', () => {
    const weekendSlots = [
      reminderSlot({
        id: 'weekend_rule',
        fireTimes: ['10:00'],
        weekdays: [6, 7]
      })
    ]
    expect(plan(saturday1000, { slots: weekendSlots, isHoliday: true }).fireReminder).toBe(false)
    expect(plan(wednesday1130, { isHoliday: true }).fireReminder).toBe(false)
    const holidayFriday = new Date(2024, 0, 5, 16, 30, 0)
    expect(plan(holidayFriday, { isHoliday: true }).fireSummary).toBe(false)
  })

  it('生效时间段闭区间：端点命中、区间外不触发', () => {
    const slot = reminderSlot({
      id: 'range_rule',
      weekdays: [6],
      fireTimes: ['08:59', '09:00', '10:00', '18:00', '18:01'],
      startTime: '09:00',
      endTime: '18:00'
    })
    expect(plan(new Date(2024, 0, 6, 9, 0, 0), { slots: [slot] }).fireReminder).toBe(true)
    expect(plan(new Date(2024, 0, 6, 18, 0, 0), { slots: [slot] }).fireReminder).toBe(true)
    expect(plan(new Date(2024, 0, 6, 10, 0, 0), { slots: [slot] }).fireReminder).toBe(true)
    expect(plan(new Date(2024, 0, 6, 8, 59, 0), { slots: [slot] }).fireReminder).toBe(false)
    expect(plan(new Date(2024, 0, 6, 18, 1, 0), { slots: [slot] }).fireReminder).toBe(false)
  })

  it('空 fireTimes 规则不触发', () => {
    const empty = [reminderSlot({ id: 'empty_rule', fireTimes: [] })]
    expect(plan(wednesday1130, { slots: empty }).fireReminder).toBe(false)
  })

  it('停用规则不触发', () => {
    const disabled = [reminderSlot({ enabled: false })]
    expect(plan(wednesday1130, { slots: disabled }).fireReminder).toBe(false)
  })

  it('多规则同时点命中聚合成一次提醒并返回全部未消费键', () => {
    const slots = [
      reminderSlot({ id: 'rule_a' }),
      reminderSlot({ id: 'rule_b' }),
      summarySlot()
    ]
    const result = plan(wednesday1130, { slots })
    expect(result.fireReminder).toBe(true)
    const date = formatLocalDate(wednesday1130)
    expect(result.reminderRuleIds).toEqual(['rule_a', 'rule_b'])
    expect(result.reminderKeys).toEqual([`fired:${date}:11:30:rule_a`, `fired:${date}:11:30:rule_b`])

    // 仅已消费其中一条时只返回未消费规则
    const partiallyFired = plan(wednesday1130, {
      slots,
      hasFired: (key) => key === `fired:${date}:11:30:rule_a`
    })
    expect(partiallyFired.fireReminder).toBe(true)
    expect(partiallyFired.reminderRuleIds).toEqual(['rule_b'])
    expect(partiallyFired.reminderKeys).toEqual([`fired:${date}:11:30:rule_b`])
  })

  it('旧幂等键 fired:date:time 已消费时抑制该时点所有规则', () => {
    const date = formatLocalDate(wednesday1130)
    const legacyKey = `fired:${date}:11:30`
    const slots = [reminderSlot({ id: 'rule_a' }), reminderSlot({ id: 'rule_b' })]
    const result = plan(wednesday1130, {
      slots,
      hasFired: (key) => key === legacyKey
    })
    expect(result.fireReminder).toBe(false)
    expect(result.reminderKeys).toEqual([])
  })

  it('提醒总开关关闭不触发提醒与汇总', () => {
    expect(plan(wednesday1130, { remindersEnabled: false }).fireReminder).toBe(false)
    expect(plan(friday1630, { remindersEnabled: false }).fireSummary).toBe(false)
  })

  it('周五 16:30 汇总固定触发且幂等；非周五不触发汇总', () => {
    const both = plan(friday1630)
    expect(both.fireReminder).toBe(true)
    expect(both.fireSummary).toBe(true)
    expect(both.summaryKey).toBe(`fired:${formatLocalDate(friday1630)}:summary`)

    const summaryFired = plan(friday1630, {
      hasFired: (key) => key === `fired:${formatLocalDate(friday1630)}:summary`
    })
    expect(summaryFired.fireReminder).toBe(true)
    expect(summaryFired.fireSummary).toBe(false)

    const thursday1630 = new Date(2024, 0, 4, 16, 30, 0)
    expect(plan(thursday1630).fireSummary).toBe(false)
  })
})
