import { describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/shared/errors'
import type { DailyReportDTO } from '../../src/shared/types'
import type { DailyReportRepository } from '../../src/main/repositories/dailyReportRepository'
import { SummaryService } from '../../src/main/services/summaryService'
import { planTick } from '../../src/main/services/schedulerLogic'
import bundledHolidays from '../../resources/holidays/holidays.json'

const NOW = new Date(2024, 0, 10, 10, 0).getTime() // 周三，本周一 2024-01-08

class MockDailyReportRepository {
  reports = new Map<string, DailyReportDTO>()

  listRange(startDate: string, endDate: string): DailyReportDTO[] {
    return [...this.reports.values()]
      .filter((report) => report.date >= startDate && report.date <= endDate)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  }

  listAll(): DailyReportDTO[] {
    return [...this.reports.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
  }
}

function report(date: string, content: string, updatedAt = 1): DailyReportDTO {
  return { date, content, createdAt: 1, updatedAt }
}

function getError(fn: () => unknown): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error('预期抛出异常，但未抛出')
}

function setup(initialReports: DailyReportDTO[] = []) {
  const repo = new MockDailyReportRepository()
  for (const item of initialReports) repo.reports.set(item.date, item)
  const broadcast = vi.fn()
  const service = new SummaryService(repo as unknown as DailyReportRepository, broadcast, () => NOW)
  return { service, repo, broadcast }
}

describe('SummaryService（基于每日日报）', () => {
  it('weekStart 必须为周一且不晚于本周一', () => {
    const { service } = setup()
    expect(getError(() => service.generate('2024-01-09', 'manual')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.generate('2024-01-15', 'manual')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.get('2024-13-01')).code).toBe('ERR_VALIDATION_001')
  })

  it('按周一至周五聚合日报，周末与跨周日报不计入', () => {
    const { service } = setup([
      report('2024-01-01', '周一日报', 10),
      report('2024-01-03', '周三日报', 30),
      report('2024-01-06', '周六日报', 60),
      report('2024-01-08', '下周一日报', 80)
    ])
    const summary = service.get('2024-01-01')
    expect(summary.days.map((day) => day.date)).toEqual([
      '2024-01-01',
      '2024-01-02',
      '2024-01-03',
      '2024-01-04',
      '2024-01-05'
    ])
    expect(summary.days.map((day) => day.content)).toEqual(['周一日报', null, '周三日报', null, null])
    expect(summary.reportCount).toBe(2)
    expect(summary.updatedAt).toBe(30)
  })

  it('空周返回全空日报与 0 计数', () => {
    const { service } = setup()
    const summary = service.get('2024-01-01')
    expect(summary.reportCount).toBe(0)
    expect(summary.days.every((day) => day.content === null)).toBe(true)
    expect(summary.updatedAt).toBe(0)
  })

  it('元旦周五跳过定时刷新，已保存的跨年周日报仍在历史汇总中', () => {
    const holidayDates = new Set(bundledHolidays.years.flatMap((year) => year.days.map((day) => day.date)))
    const slot = { id: 'summary_fri_1630', kind: 'summary' as const, fireTimes: ['16:30'],
      weekdays: [5], startTime: '00:00', endTime: '23:59', enabled: true }
    const tick = (now: Date, date: string) => planTick({
      now, slots: [slot], isHoliday: holidayDates.has(date), remindersEnabled: true, hasFired: () => false
    })
    expect(holidayDates.has('2027-01-01')).toBe(true)
    expect(tick(new Date(2027, 0, 1, 16, 30), '2027-01-01').fireSummary).toBe(false)
    expect(tick(new Date(2027, 0, 8, 16, 30), '2027-01-08').fireSummary).toBe(true)

    const { service, broadcast } = setup([report('2026-12-31', '合成跨年测试日报', 10)])
    expect(service.list()[0]).toMatchObject({ weekStart: '2026-12-28', reportCount: 1 })
    expect(service.get('2026-12-28').days.find((day) => day.date === '2026-12-31')?.content)
      .toBe('合成跨年测试日报')
    expect(broadcast).not.toHaveBeenCalled()
  })

  it('generate 广播刷新事件；list 按周分组倒序并统计日报数', () => {
    const { service, broadcast } = setup([
      report('2024-01-01', 'A', 1),
      report('2024-01-03', 'B', 3),
      report('2024-01-08', 'C', 8)
    ])
    service.generate('2024-01-01', 'manual')
    expect(broadcast).toHaveBeenCalledWith('summary:changed', { weekStart: '2024-01-01' })

    const list = service.list()
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ weekStart: '2024-01-08', reportCount: 1, updatedAt: 8 })
    expect(list[1]).toMatchObject({ weekStart: '2024-01-01', reportCount: 2, updatedAt: 3 })
  })
})
