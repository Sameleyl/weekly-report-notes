import { describe, expect, it } from 'vitest'
import type { WeeklySummaryDTO } from '../../src/shared/types'
import { buildSummaryCopyText } from '../../src/main/services/summaryCopyService'

const summary: WeeklySummaryDTO = {
  weekStart: '2026-12-21',
  weekEnd: '2026-12-25',
  days: [
    { date: '2026-12-21', source: 'manual', content: '周一日报内容', updatedAt: 1 },
    { date: '2026-12-22', source: null, content: null, updatedAt: null },
    { date: '2026-12-23', source: 'manual', content: '周三日报内容', updatedAt: 2 },
    { date: '2026-12-24', source: null, content: null, updatedAt: null },
    { date: '2026-12-25', source: 'manual', content: '周五日报内容', updatedAt: 3 }
  ],
  reportCount: 3,
  updatedAt: 3
}

describe('buildSummaryCopyText', () => {
  it('指定日期时只输出该日日报内容', () => {
    expect(buildSummaryCopyText(summary, { date: '2026-12-23' })).toBe('周三日报内容')
    expect(buildSummaryCopyText(summary, { date: '2026-12-22' })).toBe('（无）')
  })

  it('整周按日期顺序拼接有日报的日期', () => {
    const text = buildSummaryCopyText(summary)
    expect(text).toBe('【12/21 周一】\n周一日报内容\n\n【12/23 周三】\n周三日报内容\n\n【12/25 周五】\n周五日报内容')
  })

  it('整周没有日报输出（无）', () => {
    const empty: WeeklySummaryDTO = {
      ...summary,
      days: summary.days.map((day) => ({ date: day.date, source: null, content: null, updatedAt: null })),
      reportCount: 0,
      updatedAt: 0
    }
    expect(buildSummaryCopyText(empty)).toBe('（无）')
  })
})
