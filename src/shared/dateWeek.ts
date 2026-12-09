const pad2 = (n: number): string => String(n).padStart(2, '0')

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function formatLocalDate(date: Date): string {
  return formatYmd(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

export interface DateParts {
  year: number
  month: number
  day: number
}

export function parseDateParts(value: string): DateParts | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const utc = Date.UTC(year, month - 1, day)
  const dt = new Date(utc)
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null
  return { year, month, day }
}

export function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && parseDateParts(value) !== null
}

function toUtcMs(value: string): number {
  const parts = parseDateParts(value)
  if (!parts) throw new Error(`非法日期：${value}`)
  return Date.UTC(parts.year, parts.month - 1, parts.day)
}

function fromUtcMs(ms: number): string {
  const dt = new Date(ms)
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export function addDays(value: string, days: number): string {
  return fromUtcMs(toUtcMs(value) + days * 86_400_000)
}

/** 周一=1 … 周日=7 */
export function dayOfWeek(value: string): number {
  const dow = new Date(toUtcMs(value)).getUTCDay()
  return dow === 0 ? 7 : dow
}

export function weekStartOf(value: string): string {
  return addDays(value, 1 - dayOfWeek(value))
}

export function weekEndOf(weekStart: string): string {
  return addDays(weekStart, 4)
}

export function isWeekend(value: string): boolean {
  return dayOfWeek(value) >= 6
}

export function isMonday(value: string): boolean {
  return dayOfWeek(value) === 1
}

export function isFriday(value: string): boolean {
  return dayOfWeek(value) === 5
}

export function todayLocal(now: Date = new Date()): string {
  return formatLocalDate(now)
}

export function currentWeekStart(now: Date = new Date()): string {
  return weekStartOf(formatLocalDate(now))
}

export function hhmm(now: Date): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`
}
