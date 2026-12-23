import { describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/shared/errors'
import type { DailyReportDTO } from '../../src/shared/types'
import type { DailyReportRepository } from '../../src/main/repositories/dailyReportRepository'
import { DailyReportService } from '../../src/main/services/dailyReportService'

class MockDailyReportRepository {
  store = new Map<string, DailyReportDTO>()

  get(date: string): DailyReportDTO | undefined {
    return this.store.get(date)
  }

  upsert(input: { date: string; content: string; now: number }): void {
    const existing = this.store.get(input.date)
    this.store.set(input.date, {
      date: input.date,
      content: input.content,
      createdAt: existing?.createdAt ?? input.now,
      updatedAt: input.now
    })
  }

  delete(date: string): number {
    return this.store.delete(date) ? 1 : 0
  }

  listRange(startDate: string, endDate: string): DailyReportDTO[] {
    return [...this.store.values()].filter((item) => item.date >= startDate && item.date <= endDate)
  }
}

function getError(fn: () => unknown): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error('预期抛出异常，但未抛出')
}

describe('DailyReportService', () => {
  function setup() {
    const repo = new MockDailyReportRepository()
    const broadcast = vi.fn()
    let now = 1000
    const service = new DailyReportService(repo as unknown as DailyReportRepository, broadcast, () => now)
    return { service, repo, broadcast, setNow: (value: number) => (now = value) }
  }

  it('保存日报：trim 内容、保留 created_at、广播日报与周汇总变更', () => {
    const { service, broadcast, setNow } = setup()
    const saved = service.save({ date: '2026-12-23', content: '  今天完成了 A\n明天计划 B  ' })
    expect(saved?.content).toBe('今天完成了 A\n明天计划 B')
    expect(broadcast).toHaveBeenCalledWith('dailyReport:changed', {
      date: '2026-12-23',
      weekStart: '2026-12-21'
    })
    expect(broadcast).toHaveBeenCalledWith('summary:changed', { weekStart: '2026-12-21' })

    setNow(2000)
    const updated = service.save({ date: '2026-12-23', content: '更新内容' })
    expect(updated?.createdAt).toBe(1000)
    expect(updated?.updatedAt).toBe(2000)
  })

  it('留空保存会清除该日日报并返回 null', () => {
    const { service } = setup()
    service.save({ date: '2026-12-23', content: '内容' })
    expect(service.save({ date: '2026-12-23', content: '   ' })).toBeNull()
    expect(service.get('2026-12-23')).toBeNull()
  })

  it('日期非法、超长内容、范围倒置均报校验错', () => {
    const { service } = setup()
    expect(getError(() => service.get('2026-02-30')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.save({ date: '2026-12-23', content: 'x'.repeat(5001) })).code).toBe(
      'ERR_VALIDATION_001'
    )
    expect(getError(() => service.listRange({ startDate: '2026-12-25', endDate: '2026-12-21' })).code).toBe(
      'ERR_VALIDATION_001'
    )
  })
})
