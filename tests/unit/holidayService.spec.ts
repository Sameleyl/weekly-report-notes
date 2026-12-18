import { describe, expect, it, vi } from 'vitest'
import { AppError } from '../../src/shared/errors'
import { HolidayService } from '../../src/main/services/holidayService'
import type { HolidayRepository } from '../../src/main/repositories/holidayRepository'
import type { SettingRepository } from '../../src/main/repositories/settingRepository'

function createHarness(initialDates: string[] = ['2026-10-01']) {
  const dates = new Set(initialDates)
  const upsertYear = vi.fn((year: number, days: { date: string; name: string }[]) => {
    for (const day of days) dates.add(day.date)
    return days.length
  })
  const holidayRepo = {
    listAllDates: () => [...dates],
    listYear: (year: number) =>
      [...dates].filter((date) => date.startsWith(String(year))).sort().map((date) => ({ date, name: '节假日' })),
    listYears: () => [...new Set([...dates].map((date) => Number(date.slice(0, 4))))].sort(),
    upsertYear,
    transaction: <T>(fn: () => T) => fn()
  } as unknown as HolidayRepository
  const set = vi.fn()
  const settings = { get: () => null, set } as unknown as SettingRepository
  const service = new HolidayService(holidayRepo, settings)
  return { service, upsertYear, set, dates }
}

describe('HolidayService', () => {
  it('工作日/周末/法定节假日判定', () => {
    const { service } = createHarness()
    expect(service.isNonWorkday('2026-10-01')).toBe(true) // 国庆
    expect(service.isNonWorkday('2026-10-03')).toBe(true) // 周六
    expect(service.isNonWorkday('2026-10-09')).toBe(false) // 周五
  })

  it('isLegalHoliday 仅识别法定节假日，不包含普通周末', () => {
    const { service } = createHarness()
    expect(service.isLegalHoliday('2026-10-01')).toBe(true)
    expect(service.isLegalHoliday('2026-10-03')).toBe(false) // 周六非节假日
    expect(service.isLegalHoliday('2026-10-09')).toBe(false)
    expect(service.isNonWorkday('2026-10-03')).toBe(true)
  })

  it('导入幂等且刷新缓存与版本', () => {
    const { service, upsertYear, set } = createHarness()
    const json = JSON.stringify({
      version: 2,
      years: [{ year: 2027, days: [{ date: '2027-01-01', name: '元旦' }] }]
    })
    const first = service.importJson(json)
    const second = service.importJson(json)
    expect(first).toEqual({ imported: 1, years: [2027] })
    expect(second).toEqual({ imported: 1, years: [2027] })
    expect(upsertYear).toHaveBeenCalledTimes(2)
    expect(set).toHaveBeenCalledWith('holiday_dataset_version', '2', expect.any(Number))
    expect(service.isNonWorkday('2027-01-01')).toBe(true)
    expect(service.isLegalHoliday('2027-01-01')).toBe(true)
  })

  it('非法 JSON 抛 ERR_PARSE_001 且不写入', () => {
    const { service, upsertYear } = createHarness()
    try {
      service.importJson('{"version": 0, "years": []}')
      throw new Error('应当抛出异常')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe('ERR_PARSE_001')
    }
    expect(upsertYear).not.toHaveBeenCalled()
  })
})
