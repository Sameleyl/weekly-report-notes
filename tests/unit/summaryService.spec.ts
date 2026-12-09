import { describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/shared/errors'
import type { SummaryItemDTO, TodoDTO } from '../../src/shared/types'
import type {
  NewSummaryItem,
  SummaryItemRow,
  SummaryMainRow,
  SummaryMetaRow,
  SummaryRepository
} from '../../src/main/repositories/summaryRepository'
import type { TodoRepository } from '../../src/main/repositories/todoRepository'
import { SummaryService } from '../../src/main/services/summaryService'

const NOW = new Date(2024, 0, 10, 10, 0).getTime() // 周三，本周一 2024-01-08

class MockSummaryRepository {
  mains = new Map<string, SummaryMainRow>()
  items = new Map<string, SummaryItemRow[]>()

  transaction<T>(fn: () => T): T {
    return fn()
  }

  upsertMain(input: {
    id: string
    weekStart: string
    weekEnd: string
    generationType: 'auto' | 'manual'
    now: number
  }): void {
    const existing = this.mains.get(input.weekStart)
    if (existing) {
      existing.week_end = input.weekEnd
      existing.generation_type = input.generationType
      existing.generated_at = input.now
      existing.updated_at = input.now
      return
    }
    this.mains.set(input.weekStart, {
      id: input.id,
      week_start: input.weekStart,
      week_end: input.weekEnd,
      note: '',
      generation_type: input.generationType,
      generated_at: input.now,
      updated_at: input.now
    })
    this.items.set(input.id, [])
  }

  getByWeek(weekStart: string): SummaryMainRow | undefined {
    return this.mains.get(weekStart)
  }

  getById(id: string): SummaryMainRow | undefined {
    return [...this.mains.values()].find((row) => row.id === id)
  }

  listMain(): SummaryMetaRow[] {
    return [...this.mains.values()].map((row) => {
      const items = this.items.get(row.id) ?? []
      return {
        ...row,
        completed_count: items.filter((item) => item.status === 'done').length,
        unfinished_count: items.filter((item) => item.status === 'open').length
      }
    })
  }

  updateNote(weekStart: string, note: string, now: number): number {
    const row = this.mains.get(weekStart)
    if (!row) return 0
    row.note = note
    row.updated_at = now
    return 1
  }

  replaceItems(summaryId: string, items: NewSummaryItem[]): void {
    this.items.set(
      summaryId,
      items.map((item, index) => ({
        id: `item-${index}`,
        summary_id: summaryId,
        todo_id: item.todoId,
        content: item.content,
        status: item.status,
        completed_at: item.completedAt,
        sort_order: item.sortOrder
      }))
    )
  }

  getItems(summaryId: string): SummaryItemRow[] {
    return this.items.get(summaryId) ?? []
  }

  syncItemContentByTodoId(): number {
    return 0
  }
}

function todo(id: string, content: string, status: 'open' | 'done', todoDate: string): TodoDTO {
  return {
    id,
    content,
    status,
    todoDate,
    createdAt: 1,
    updatedAt: 1,
    completedAt: status === 'done' ? 2 : null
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

function setup(initialTodos: TodoDTO[] = []) {
  const summaryRepo = new MockSummaryRepository()
  const todos = { listByDateRange: vi.fn(() => initialTodos) } as unknown as TodoRepository
  const broadcast = vi.fn()
  const service = new SummaryService(
    summaryRepo as unknown as SummaryRepository,
    todos,
    broadcast,
    () => NOW
  )
  return { service, summaryRepo, broadcast }
}

describe('SummaryService', () => {
  it('weekStart 必须为周一且不晚于本周一', () => {
    const { service } = setup()
    expect(getError(() => service.generate('2024-01-09', 'manual')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.generate('2024-01-15', 'manual')).code).toBe('ERR_VALIDATION_001')
  })

  it('生成：两组计数正确、广播、空周也可生成', () => {
    const { service, broadcast } = setup([
      todo('a', '完成1', 'done', '2024-01-02'),
      todo('b', '完成2', 'done', '2024-01-03'),
      todo('c', '未完成', 'open', '2024-01-04'),
      todo('d', '周六', 'open', '2024-01-06')
    ])
    const summary = service.generate('2024-01-01', 'manual')
    expect(summary.counts).toEqual({ completed: 2, unfinished: 1 })
    expect(summary.completed.map((item) => item.content)).toEqual(['完成1', '完成2'])
    expect(summary.unfinished.map((item) => item.content)).toEqual(['未完成'])
    expect(broadcast).toHaveBeenCalledWith('summary:changed', { weekStart: '2024-01-01' })

    const empty = service.generate('2023-12-25', 'manual')
    expect(empty.counts).toEqual({ completed: 0, unfinished: 0 })
  })

  it('同周重复生成：仅一行且保留备注', () => {
    const { service } = setup([todo('a', '事项', 'open', '2024-01-02')])
    service.generate('2024-01-01', 'manual')
    service.updateNote('2024-01-01', '我的备注')
    const again = service.generate('2024-01-01', 'auto')
    expect(again.note).toBe('我的备注')
    expect(again.generationType).toBe('auto')
    expect(service.list()).toHaveLength(1)
  })

  it('备注：超长校验、未生成 ERR_NOT_FOUND_002', () => {
    const { service } = setup()
    service.generate('2024-01-01', 'manual')
    expect(getError(() => service.updateNote('2024-01-01', 'x'.repeat(2001))).code).toBe(
      'ERR_VALIDATION_001'
    )
    expect(getError(() => service.updateNote('2023-12-25', 'x')).code).toBe('ERR_NOT_FOUND_002')
  })

  it('未生成的周 get 返回 null；list 聚合计数', () => {
    const { service } = setup([todo('a', '完成', 'done', '2024-01-02')])
    expect(service.get('2023-12-25')).toBeNull()
    service.generate('2024-01-01', 'manual')
    const list = service.list()
    expect(list[0]).toMatchObject({
      weekStart: '2024-01-01',
      total: 1,
      completedCount: 1,
      unfinishedCount: 0
    })
    const item: SummaryItemDTO | undefined = service.get('2024-01-01')?.completed[0]
    expect(item?.content).toBe('完成')
  })
})
