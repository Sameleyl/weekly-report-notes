import { dayOfWeek, formatLocalDate, hhmm, isFriday } from '../../shared/dateWeek'
import {
  isTimeWithinRange,
  parseFireTimes,
  parseWeekdayScope,
  serializeWeekdays
} from '../../shared/reminderRule'

export { isTimeWithinRange, parseFireTimes, parseWeekdayScope, serializeWeekdays }

export interface ReminderSlot {
  id: string
  kind: 'reminder' | 'summary'
  fireTimes: string[]
  /** 适用星期：1=周一…7=周日，升序去重。 */
  weekdays: number[]
  /** 生效时间段开始 HH:mm。 */
  startTime: string
  /** 生效时间段结束 HH:mm。 */
  endTime: string
  enabled: boolean
}

export interface TickPlan {
  date: string
  time: string
  fireReminder: boolean
  /** 本次命中的提醒规则幂等键：`fired:<date>:<time>:<ruleId>`。 */
  reminderKeys: string[]
  reminderRuleIds: string[]
  fireSummary: boolean
  summaryKey: string
}

export function reminderKeyOf(date: string, time: string, ruleId: string): string {
  return `fired:${date}:${time}:${ruleId}`
}

export function legacyReminderKeyOf(date: string, time: string): string {
  return `fired:${date}:${time}`
}

/**
 * 单次 tick 的纯判定：仅当前分钟命中且幂等键未消费时触发；不做补发。
 * - 星期由规则自身决定（周末勾选即生效），法定节假日一票否决提醒与汇总。
 * - 时间段为闭区间 `[startTime, endTime]`，时点可多选（空数组不触发）。
 * - 每规则幂等键 `fired:<date>:<time>:<ruleId>`，同时兼容旧键 `fired:<date>:<time>`。
 * - 多条规则同时点命中聚合成一次提醒（`reminderKeys` 全量返回）。
 * - 周汇总固定周五 16:30（规则仍须 kind='summary'、weekday 含 5、fireTimes 含当前时间）。
 */
export function planTick(input: {
  now: Date
  slots: ReminderSlot[]
  isHoliday: boolean
  remindersEnabled: boolean
  hasFired: (key: string) => boolean
}): TickPlan {
  const date = formatLocalDate(input.now)
  const time = hhmm(input.now)
  const summaryKey = `fired:${date}:summary`
  const plan: TickPlan = {
    date,
    time,
    fireReminder: false,
    reminderKeys: [],
    reminderRuleIds: [],
    fireSummary: false,
    summaryKey
  }

  if (!input.remindersEnabled) return plan

  const dow = dayOfWeek(date)
  const legacyKey = legacyReminderKeyOf(date, time)

  if (!input.isHoliday) {
    const matched = input.slots.filter((slot) => {
      if (!slot.enabled || slot.kind !== 'reminder') return false
      if (!slot.weekdays.includes(dow)) return false
      if (!slot.fireTimes.includes(time)) return false
      if (!isTimeWithinRange(time, slot.startTime, slot.endTime)) return false
      const ruleKey = reminderKeyOf(date, time, slot.id)
      return !input.hasFired(ruleKey) && !input.hasFired(legacyKey)
    })
    if (matched.length > 0) {
      plan.fireReminder = true
      plan.reminderRuleIds = matched.map((slot) => slot.id)
      plan.reminderKeys = matched.map((slot) => reminderKeyOf(date, time, slot.id))
    }

    const summarySlot = input.slots.find(
      (slot) =>
        slot.enabled &&
        slot.kind === 'summary' &&
        slot.weekdays.includes(5) &&
        isFriday(date) &&
        slot.fireTimes.includes(time)
    )
    if (summarySlot && !input.hasFired(summaryKey)) {
      plan.fireSummary = true
    }
  }

  return plan
}
