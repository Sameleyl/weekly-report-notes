import { describe, expect, it } from 'vitest'

import type { WeeklySummaryDTO } from '../../src/shared/types'
import { buildSummaryCopyText } from '../../src/main/services/summaryCopyService'

const summary: WeeklySummaryDTO = {
  id: 's1',
  weekStart: '2026-12-21',
  weekEnd: '2026-12-25',
  note: '旧备注',
  generationType: 'manual',
  generatedAt: 1,
  updatedAt: 1,
  completed: [
    { todoId: 'a', content: '周三完成A', status: 'done', completedAt: 1, sortOrder: 0 },
    { todoId: 'b', content: '周四完成B', status: 'done', completedAt: 2, sortOrder: 1 }
  ],
  unfinished: [
    { todoId: 'c', content: '周三未完成C', status: 'open', completedAt: null, sortOrder: 0 },
    { todoId: 'd', content: '周五未完成D', status: 'open', completedAt: null, sortOrder: 1 }
  ],
  counts: { completed: 2, unfinished: 2 }
}

const todoDates: Record<string, string> = {
  a: '2026-12-23',
  b: '2026-12-24',
  c: '2026-12-23',
  d: '2026-12-25'
}

describe('buildSummaryCopyText', () => {
  it('指定日期时只输出当日完成/未完成，且无备注段', () => {
    const text = buildSummaryCopyText(summary, { date: '2026-12-23', todoDates })
    expect(text).toContain('【2026-12-23 已完成】')
    expect(text).toContain('1. 周三完成A')
    expect(text).not.toContain('周四完成B')
    expect(text).toContain('【2026-12-23 未完成】')
    expect(text).toContain('1. 周三未完成C')
    expect(text).not.toContain('周五未完成D')
    expect(text).not.toContain('备注')
    expect(text).not.toContain('旧备注')
  })

  it('整周且空日期组输出（无）', () => {
    const text = buildSummaryCopyText(summary)
    expect(text).toContain('【本周 已完成】')
    expect(text).toContain('1. 周三完成A')
    expect(text).toContain('2. 周四完成B')
    expect(text).not.toContain('旧备注')
  })
})
