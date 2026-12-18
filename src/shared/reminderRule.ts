import type { ReminderRuleInput } from './types'

/** `HH:mm` 24 小时制合法时间格式（00:00–23:59）。 */
export const HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

/** 单条规则允许的最多提醒时点数。 */
export const MAX_FIRE_TIMES = 24

/** 星期编号（1=周一…7=周日）到中文标签。 */
export const WEEKDAY_LABELS: Record<number, string> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  7: '周日'
}

/** 默认适用星期：周一至周五。 */
export const DEFAULT_WEEKDAYS: number[] = [1, 2, 3, 4, 5]

/** 默认生效时间段（闭区间）。 */
export const DEFAULT_TIME_RANGE = { startTime: '00:00', endTime: '23:59' } as const

export type ReminderRuleValidationResult =
  | { ok: true; value: ReminderRuleInput }
  | { ok: false; message: string }

export function isValidHhmm(value: unknown): value is string {
  return typeof value === 'string' && HHMM_PATTERN.test(value)
}

function normalizeWeekdays(days: number[]): number[] {
  return [...new Set(days)].sort((a, b) => a - b)
}

function normalizeFireTimes(times: string[]): string[] {
  return [...new Set(times)].sort()
}

/**
 * 校验并规范化提醒规则入参（前后端共用同一口径）。
 * 通过时返回 `weekdays`/`fireTimes` 升序去重后的值；失败返回用户可读提示。
 */
export function validateReminderRuleInput(input: ReminderRuleInput): ReminderRuleValidationResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, message: '规则参数不合法' }
  }

  const rawWeekdays = input.weekdays
  if (!Array.isArray(rawWeekdays) || rawWeekdays.length === 0) {
    return { ok: false, message: '请至少选择一个适用星期' }
  }
  if (rawWeekdays.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) {
    return { ok: false, message: '适用星期必须为 1-7 的整数' }
  }

  const startTime = typeof input.startTime === 'string' ? input.startTime.trim() : input.startTime
  const endTime = typeof input.endTime === 'string' ? input.endTime.trim() : input.endTime
  if (!isValidHhmm(startTime) || !isValidHhmm(endTime)) {
    return { ok: false, message: '时间格式应为 HH:mm' }
  }
  if (endTime <= startTime) {
    return { ok: false, message: '生效时间段结束时间必须晚于开始时间' }
  }

  const rawFireTimes = input.fireTimes
  if (!Array.isArray(rawFireTimes)) {
    return { ok: false, message: '提醒时点格式应为 HH:mm' }
  }
  const fireTimes = rawFireTimes.map((time) => (typeof time === 'string' ? time.trim() : time))
  if (fireTimes.some((time) => !isValidHhmm(time))) {
    return { ok: false, message: '时间格式应为 HH:mm' }
  }
  if (new Set(fireTimes).size !== fireTimes.length) {
    return { ok: false, message: '提醒时点不能重复' }
  }
  if (fireTimes.length > MAX_FIRE_TIMES) {
    return { ok: false, message: `每条规则最多设置 ${MAX_FIRE_TIMES} 个提醒时点` }
  }

  if (typeof input.enabled !== 'boolean') {
    return { ok: false, message: '启用状态必须为布尔值' }
  }

  if (input.id !== undefined && typeof input.id !== 'string') {
    return { ok: false, message: '规则 ID 必须为字符串' }
  }

  const normalized: ReminderRuleInput = {
    weekdays: normalizeWeekdays(rawWeekdays),
    startTime,
    endTime,
    fireTimes: normalizeFireTimes(fireTimes as string[]),
    enabled: input.enabled
  }
  if (input.id !== undefined) normalized.id = input.id
  return { ok: true, value: normalized }
}

/** 将星期编号数组序列化为升序去重的数字 CSV（如 `1,2,3,4,5`）。 */
export function serializeWeekdays(days: number[]): string {
  const valid = normalizeWeekdays(days.filter((day) => Number.isInteger(day) && day >= 1 && day <= 7))
  return valid.join(',')
}

/**
 * 解析 `weekday_scope`：兼容旧值 `MON_FRI`（1-5）、`FRI`（5）与数字 CSV；
 * 非法 token 忽略，返回升序去重数组。
 */
export function parseWeekdayScope(scope: string): number[] {
  if (typeof scope !== 'string' || !scope.trim()) return []
  const result: number[] = []
  for (const rawToken of scope.split(',')) {
    const token = rawToken.trim().toUpperCase()
    if (!token) continue
    if (token === 'MON_FRI') {
      result.push(1, 2, 3, 4, 5)
      continue
    }
    if (token === 'FRI') {
      result.push(5)
      continue
    }
    if (/^[1-7]$/.test(token)) {
      result.push(Number(token))
    }
  }
  return normalizeWeekdays(result)
}

/**
 * 解析 `fire_times`（JSON 字符串数组，容错脏数据）：
 * 过滤非法 HH:mm、去重并升序返回。
 */
export function parseFireTimes(raw: string): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const valid = parsed
    .filter((item): item is string => isValidHhmm(item))
    .map((item) => item.trim())
  return normalizeFireTimes(valid)
}

/** 判断时间是否落在生效时间段闭区间 `[start, end]` 内。 */
export function isTimeWithinRange(time: string, start: string, end: string): boolean {
  if (!isValidHhmm(time) || !isValidHhmm(start) || !isValidHhmm(end)) return false
  if (start >= end) return false
  return time >= start && time <= end
}
