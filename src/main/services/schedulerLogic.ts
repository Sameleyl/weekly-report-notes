import { dayOfWeek, formatLocalDate, hhmm, isFriday } from '../../shared/dateWeek'

export interface ReminderSlot {
  id: string
  kind: 'reminder' | 'summary'
  fireTime: string
  weekdayScope: string
  enabled: boolean
}

export interface TickPlan {
  date: string
  time: string
  fireReminder: boolean
  fireSummary: boolean
  reminderKey: string
  summaryKey: string
}

function inScope(scope: string, dow: number): boolean {
  if (scope === 'MON_FRI') return dow >= 1 && dow <= 5
  if (scope === 'FRI') return dow === 5
  return false
}

/**
 * 单次 tick 的纯判定：仅当前分钟命中且幂等键未消费时触发；不做补发。
 * date/time 采用本地日历；周末/节假日由 isNonWorkday 前置排除。
 */
export function planTick(input: {
  now: Date
  slots: ReminderSlot[]
  isNonWorkday: boolean
  remindersEnabled: boolean
  hasFired: (key: string) => boolean
}): TickPlan {
  const date = formatLocalDate(input.now)
  const time = hhmm(input.now)
  const reminderKey = `fired:${date}:${time}`
  const summaryKey = `fired:${date}:summary`
  const plan: TickPlan = { date, time, fireReminder: false, fireSummary: false, reminderKey, summaryKey }

  if (!input.remindersEnabled || input.isNonWorkday) return plan

  const dow = dayOfWeek(date)
  const reminderSlot = input.slots.find(
    (slot) => slot.enabled && slot.kind === 'reminder' && slot.fireTime === time && inScope(slot.weekdayScope, dow)
  )
  if (reminderSlot && !input.hasFired(reminderKey)) plan.fireReminder = true

  const summarySlot = input.slots.find(
    (slot) => slot.enabled && slot.kind === 'summary' && slot.fireTime === time && inScope(slot.weekdayScope, dow)
  )
  if (summarySlot && isFriday(date) && !input.hasFired(summaryKey)) plan.fireSummary = true

  return plan
}
