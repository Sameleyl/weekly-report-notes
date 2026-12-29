import { randomUUID } from 'node:crypto'
import { AppError, ERROR_CODES } from '../../shared/errors'
import { formatLocalDate, isValidDateString } from '../../shared/dateWeek'
import type { TodoDTO, TodoListInput, TodoStatus } from '../../shared/types'
import type { TodoRepository } from '../repositories/todoRepository'
import type { SummaryRepository } from '../repositories/summaryRepository'
import type { BroadcastFn } from './broadcast'

const MAX_CONTENT_LENGTH = 500

function normalizeContent(content: unknown): string {
  if (typeof content !== 'string' || !content.trim()) {
    throw new AppError(ERROR_CODES.VALIDATION_002)
  }
  const trimmed = content.trim()
  if (trimmed.length > MAX_CONTENT_LENGTH) {
    throw new AppError(ERROR_CODES.VALIDATION_001, `待办内容不能超过 ${MAX_CONTENT_LENGTH} 字`)
  }
  return trimmed
}

export class TodoService {
  constructor(
    private readonly todos: TodoRepository,
    private readonly summaries: SummaryRepository,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now
  ) {}

  create(input: { content: string; todoDate?: string }): TodoDTO {
    const content = normalizeContent(input.content)
    const todoDate = input.todoDate ?? formatLocalDate(new Date(this.clock()))
    if (!isValidDateString(todoDate)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, '所属日期格式不正确')
    }
    const id = randomUUID()
    const now = this.clock()
    this.todos.insert({ id, content, todoDate, now })
    this.broadcast('todo:changed', { reason: 'create', todoId: id })
    return this.todos.getById(id) as TodoDTO
  }

  updateContent(input: { id: string; content: string }): TodoDTO {
    const content = normalizeContent(input.content)
    const existing = this.todos.getById(input.id)
    if (!existing) throw new AppError(ERROR_CODES.NOT_FOUND_001)
    const now = this.clock()
    this.todos.transaction(() => {
      this.todos.updateContent(input.id, content, now)
      this.summaries.syncItemContentByTodoId(input.id, content)
    })
    this.broadcast('todo:changed', { reason: 'update', todoId: input.id })
    return this.todos.getById(input.id) as TodoDTO
  }

  setStatus(input: { id: string; completed: boolean }): TodoDTO {
    const existing = this.todos.getById(input.id)
    if (!existing) throw new AppError(ERROR_CODES.NOT_FOUND_001)
    const status: TodoStatus = input.completed ? 'done' : 'open'
    // 重复同一状态不是新的完成动作，保留首次完成的实际日期。
    if (existing.status === status) return existing
    const now = this.clock()
    const completedAt = input.completed ? now : null
    this.todos.setStatus(input.id, status, completedAt, now)
    this.broadcast('todo:changed', { reason: 'status', todoId: input.id })
    return this.todos.getById(input.id) as TodoDTO
  }

  delete(input: { id: string }): { id: string; deleted: true } {
    const existing = this.todos.getById(input.id)
    if (!existing) throw new AppError(ERROR_CODES.NOT_FOUND_001)
    this.todos.delete(input.id)
    this.broadcast('todo:changed', { reason: 'delete', todoId: input.id })
    return { id: input.id, deleted: true }
  }

  list(input: TodoListInput): TodoDTO[] {
    if (!input || (input.filter !== 'day' && input.filter !== 'open' && input.filter !== 'all')) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'filter 必须为 day/open/all')
    }
    if (input.filter === 'day') {
      if (!isValidDateString(input.date)) {
        throw new AppError(ERROR_CODES.VALIDATION_001, '按日期查询必须提供合法 date')
      }
      return this.todos.listByDate(input.date)
    }
    if (input.filter === 'open') return this.todos.listAll('open')
    if (input.status !== undefined && input.status !== 'open' && input.status !== 'done') {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'status 必须为 open/done')
    }
    return this.todos.listAll(input.status)
  }
}
