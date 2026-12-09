import { randomUUID } from 'node:crypto'
import { AppError, ERROR_CODES } from '../../shared/errors'
import {
  currentWeekStart,
  isValidDateString,
  isMonday,
  weekEndOf
} from '../../shared/dateWeek'
import type {
  SummaryGenerationType,
  SummaryItemDTO,
  SummaryMetaDTO,
  WeeklySummaryDTO
} from '../../shared/types'
import type { TodoRepository } from '../repositories/todoRepository'
import type { SummaryItemRow, SummaryMainRow, SummaryMetaRow, SummaryRepository } from '../repositories/summaryRepository'
import type { BroadcastFn } from './broadcast'
import { buildSummaryItems } from './summarySnapshot'

const MAX_NOTE_LENGTH = 2000

function toItemDto(row: SummaryItemRow): SummaryItemDTO {
  return {
    todoId: row.todo_id,
    content: row.content,
    status: row.status,
    completedAt: row.completed_at,
    sortOrder: row.sort_order
  }
}

export class SummaryService {
  constructor(
    private readonly summaries: SummaryRepository,
    private readonly todos: TodoRepository,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now
  ) {}

  generate(weekStartInput: string | undefined, trigger: SummaryGenerationType): WeeklySummaryDTO {
    const weekStart = weekStartInput ?? currentWeekStart(new Date(this.clock()))
    if (!isValidDateString(weekStart) || !isMonday(weekStart)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为合法周一日期')
    }
    if (weekStart > currentWeekStart(new Date(this.clock()))) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 不能晚于本周一')
    }
    const weekEnd = weekEndOf(weekStart)
    const now = this.clock()
    this.summaries.transaction(() => {
      const existing = this.summaries.getByWeek(weekStart)
      const summaryId = existing?.id ?? randomUUID()
      this.summaries.upsertMain({ id: summaryId, weekStart, weekEnd, generationType: trigger, now })
      const weekTodos = this.todos.listByDateRange(weekStart, weekEnd)
      this.summaries.replaceItems(summaryId, buildSummaryItems(weekTodos, weekStart, weekEnd))
    })
    this.broadcast('summary:changed', { weekStart })
    return this.get(weekStart) as WeeklySummaryDTO
  }

  get(weekStartInput?: string): WeeklySummaryDTO | null {
    const weekStart = weekStartInput ?? currentWeekStart(new Date(this.clock()))
    if (!isValidDateString(weekStart)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为 YYYY-MM-DD')
    }
    const main = this.summaries.getByWeek(weekStart)
    if (!main) return null
    return this.toDto(main, this.summaries.getItems(main.id))
  }

  updateNote(weekStart: string, note: string): WeeklySummaryDTO {
    if (!isValidDateString(weekStart)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为 YYYY-MM-DD')
    }
    if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) {
      throw new AppError(ERROR_CODES.VALIDATION_001, `备注不能超过 ${MAX_NOTE_LENGTH} 字`)
    }
    const now = this.clock()
    const changes = this.summaries.updateNote(weekStart, note, now)
    if (changes === 0) throw new AppError(ERROR_CODES.NOT_FOUND_002)
    this.broadcast('summary:changed', { weekStart })
    return this.summaries.getByWeek(weekStart)
      ? (this.get(weekStart) as WeeklySummaryDTO)
      : (() => {
          throw new AppError(ERROR_CODES.NOT_FOUND_002)
        })()
  }

  list(): SummaryMetaDTO[] {
    return this.summaries.listMain().map((row: SummaryMetaRow) => ({
      weekStart: row.week_start,
      weekEnd: row.week_end,
      generatedAt: row.generated_at,
      generationType: row.generation_type,
      notePreview: row.note.slice(0, 60),
      total: row.completed_count + row.unfinished_count,
      completedCount: row.completed_count,
      unfinishedCount: row.unfinished_count
    }))
  }

  private toDto(main: SummaryMainRow, itemRows: SummaryItemRow[]): WeeklySummaryDTO {
    const items = itemRows.map(toItemDto)
    const completed = items.filter((item) => item.status === 'done')
    const unfinished = items.filter((item) => item.status === 'open')
    return {
      id: main.id,
      weekStart: main.week_start,
      weekEnd: main.week_end,
      note: main.note,
      generationType: main.generation_type,
      generatedAt: main.generated_at,
      updatedAt: main.updated_at,
      completed,
      unfinished,
      counts: { completed: completed.length, unfinished: unfinished.length }
    }
  }
}
