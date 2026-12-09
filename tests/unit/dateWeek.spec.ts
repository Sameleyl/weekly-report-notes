import { describe, expect, it } from 'vitest'
import {
  addDays,
  dayOfWeek,
  formatLocalDate,
  hhmm,
  isFriday,
  isMonday,
  isValidDateString,
  isWeekend,
  parseDateParts,
  weekEndOf,
  weekStartOf
} from '../../src/main/utils/dateWeek'

describe('dateWeek 纯函数', () => {
  it('周一/周日边界：周起点为周一', () => {
    expect(isMonday('2024-01-01')).toBe(true)
    expect(weekStartOf('2024-01-01')).toBe('2024-01-01')
    expect(weekStartOf('2024-01-07')).toBe('2024-01-01')
    expect(weekEndOf('2024-01-01')).toBe('2024-01-05')
    expect(dayOfWeek('2024-01-07')).toBe(7)
  })

  it('周末判定', () => {
    expect(isWeekend('2024-01-06')).toBe(true)
    expect(isWeekend('2024-01-07')).toBe(true)
    expect(isWeekend('2024-01-05')).toBe(false)
    expect(isFriday('2024-01-05')).toBe(true)
  })

  it('跨月、跨年', () => {
    expect(weekStartOf('2024-03-01')).toBe('2024-02-26')
    expect(weekStartOf('2025-01-01')).toBe('2024-12-30')
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01')
    expect(addDays('2025-01-01', -1)).toBe('2024-12-31')
  })

  it('闰年与非法日期', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01')
    expect(addDays('2023-02-28', 1)).toBe('2023-03-01')
    expect(isValidDateString('2024-02-29')).toBe(true)
    expect(isValidDateString('2023-02-29')).toBe(false)
    expect(isValidDateString('2024-13-01')).toBe(false)
    expect(isValidDateString('2024-2-3')).toBe(false)
    expect(parseDateParts('2024-04-31')).toBeNull()
  })

  it('本地日期格式化与时刻', () => {
    const local = new Date(2024, 0, 5, 9, 5)
    expect(formatLocalDate(local)).toBe('2024-01-05')
    expect(hhmm(local)).toBe('09:05')
  })
})
