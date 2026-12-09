import { describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/shared/errors'
import type { TodoDTO, TodoStatus } from '../../src/shared/types'
import type { SummaryRepository } from '../../src/main/repositories/summaryRepository'
import type { TodoRepository } from '../../src/main/repositories/todoRepository'
import { TodoService } from '../../src/main/services/todoService'

const NOW = new Date(2024, 0, 5, 10, 0).getTime()

function createTodoRepo() {
  const store = new Map<string, TodoDTO>()
  const repo = {
    transaction: <T>(fn: () => T): T => {
      const snapshot = new Map([...store.entries()].map(([key, value]) => [key, { ...value }]))
      try {
        return fn()
      } catch (error) {
        store.clear()
        for (const [key, value] of snapshot) store.set(key, value)
        throw error
      }
    },
    insert: (input: { id: string; content: string; todoDate: string; now: number }) => {
      store.set(input.id, {
        id: input.id,
        content: input.content,
        status: 'open',
        todoDate: input.todoDate,
        createdAt: input.now,
        updatedAt: input.now,
        completedAt: null
      })
    },
    getById: (id: string) => store.get(id),
    listByDate: (date: string) => [...store.values()].filter((item) => item.todoDate === date),
    listOpenBefore: (date: string) =>
      [...store.values()].filter((item) => item.status === 'open' && item.todoDate < date),
    listByDateRange: (start: string, end: string) =>
      [...store.values()].filter((item) => item.todoDate >= start && item.todoDate <= end),
    listAll: (status?: TodoStatus) =>
      status ? [...store.values()].filter((item) => item.status === status) : [...store.values()],
    updateContent: (id: string, content: string, now: number) => {
      const existing = store.get(id)
      if (!existing) return 0
      store.set(id, { ...existing, content, updatedAt: now })
      return 1
    },
    setStatus: (id: string, status: TodoStatus, completedAt: number | null, now: number) => {
      const existing = store.get(id)
      if (!existing) return 0
      store.set(id, { ...existing, status, completedAt, updatedAt: now })
      return 1
    },
    delete: (id: string) => (store.delete(id) ? 1 : 0)
  }
  return { repo: repo as unknown as TodoRepository, store }
}

function getError(fn: () => unknown): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error('预期抛出异常，但未抛出')
}

describe('TodoService', () => {
  function setup() {
    const { repo, store } = createTodoRepo()
    const sync = vi.fn(() => 0)
    const summaryRepo = { syncItemContentByTodoId: sync } as unknown as SummaryRepository
    const broadcast = vi.fn()
    const service = new TodoService(repo, summaryRepo, broadcast, () => NOW)
    return { service, store, sync, broadcast }
  }

  it('创建：trim、默认当天、广播', () => {
    const { service, broadcast } = setup()
    const created = service.create({ content: '  写周报  ' })
    expect(created.content).toBe('写周报')
    expect(created.status).toBe('open')
    expect(created.todoDate).toBe('2024-01-05')
    expect(broadcast).toHaveBeenCalledWith('todo:changed', { reason: 'create', todoId: created.id })
  })

  it('创建：空内容 ERR_VALIDATION_002，非法日期 ERR_VALIDATION_001', () => {
    const { service } = setup()
    expect(getError(() => service.create({ content: '   ' })).code).toBe('ERR_VALIDATION_002')
    expect(getError(() => service.create({ content: 'x', todoDate: '2024-02-30' })).code).toBe(
      'ERR_VALIDATION_001'
    )
  })

  it('编辑：同步快照文本；不存在返回 ERR_NOT_FOUND_001', () => {
    const { service, sync } = setup()
    const created = service.create({ content: '旧文本' })
    const updated = service.updateContent({ id: created.id, content: '新文本' })
    expect(updated.content).toBe('新文本')
    expect(sync).toHaveBeenCalledWith(created.id, '新文本')
    expect(getError(() => service.updateContent({ id: 'missing', content: 'x' })).code).toBe(
      'ERR_NOT_FOUND_001'
    )
  })

  it('编辑事务失败：整体回滚且抛出异常', () => {
    const { service, store, sync } = setup()
    const created = service.create({ content: '旧文本' })
    sync.mockImplementation(() => {
      throw new Error('boom')
    })
    expect(getError(() => service.updateContent({ id: created.id, content: '新文本' })).message).toBe('boom')
    expect(store.get(created.id)?.content).toBe('旧文本')
  })

  it('勾选/取消勾选维护 completed_at，不写快照', () => {
    const { service, sync } = setup()
    const created = service.create({ content: '事项' })
    const done = service.setStatus({ id: created.id, completed: true })
    expect(done.status).toBe('done')
    expect(done.completedAt).toBe(NOW)
    const reopened = service.setStatus({ id: created.id, completed: false })
    expect(reopened.status).toBe('open')
    expect(reopened.completedAt).toBeNull()
    expect(sync).not.toHaveBeenCalled()
  })

  it('删除：成功返回 deleted；不存在返回 ERR_NOT_FOUND_001', () => {
    const { service } = setup()
    const created = service.create({ content: '待删除' })
    expect(service.delete({ id: created.id })).toEqual({ id: created.id, deleted: true })
    expect(getError(() => service.delete({ id: created.id })).code).toBe('ERR_NOT_FOUND_001')
  })

  it('列表：day 缺日期报校验错；open 仅返回未完成', () => {
    const { service } = setup()
    service.create({ content: 'A' })
    const b = service.create({ content: 'B' })
    service.setStatus({ id: b.id, completed: true })
    expect(getError(() => service.list({ filter: 'day' })).code).toBe('ERR_VALIDATION_001')
    expect(service.list({ filter: 'open' }).map((item) => item.content)).toEqual(['A'])
    expect(service.list({ filter: 'day', date: '2024-01-05' })).toHaveLength(2)
  })
})
