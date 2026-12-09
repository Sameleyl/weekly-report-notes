import { dayOfWeek } from '../../shared/dateWeek'

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(
    date.getMinutes()
  )}`
}

export function timeOf(timestamp: number): string {
  const date = new Date(timestamp)
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export function shortDate(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`
}

export function chineseDate(iso: string): string {
  return `${iso.slice(0, 4)} 年 ${Number(iso.slice(5, 7))} 月 ${Number(iso.slice(8, 10))} 日`
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function weekdayLabel(iso: string): string {
  return WEEKDAY_LABELS[dayOfWeek(iso) % 7]
}

export function isoWeekNumber(iso: string): number {
  const parts = iso.split('-').map(Number)
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

export function formatWeekRange(weekStart: string, weekEnd: string): string {
  return `${weekStart} ~ ${weekEnd}`
}

export function generationTypeLabel(type: 'auto' | 'manual'): string {
  return type === 'auto' ? '自动' : '手动'
}
