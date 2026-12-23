import { AppError, ERROR_CODES } from '../../shared/errors'
import type { WeeklySummaryDTO } from '../../shared/types'
import type { TodoRepository } from '../repositories/todoRepository'
import type { SummaryService } from './summaryService'

const EMPTY_GROUP_TEXT = '（无）'

export interface SummaryCopyOptions {
  /** 指定某一天时只复制该日的完成/未完成内容。 */
  date?: string
  /** todoId → todoDate 映射，用于按日筛选快照项。 */
  todoDates?: Record<string, string>
}

/** 纯文本复制格式：按日（或整周）输出完成/未完成，不再包含备注段。 */
export function buildSummaryCopyText(summary: WeeklySummaryDTO, options: SummaryCopyOptions = {}): string {
  const date = options.date
  const todoDates = options.todoDates ?? {}
  const matchesDay = (todoId: string): boolean => !date || todoDates[todoId] === date
  const completed = summary.completed.filter((item) => matchesDay(item.todoId))
  const unfinished = summary.unfinished.filter((item) => matchesDay(item.todoId))

  const lines: string[] = [`【${date ?? '本周'} 已完成】`]
  if (completed.length === 0) {
    lines.push(EMPTY_GROUP_TEXT)
  } else {
    completed.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }

  lines.push('', `【${date ?? '本周'} 未完成】`)
  if (unfinished.length === 0) {
    lines.push(EMPTY_GROUP_TEXT)
  } else {
    unfinished.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }

  return lines.join('\n')
}

export class SummaryCopyService {
  constructor(
    private readonly summaries: SummaryService,
    private readonly writeText: (text: string) => void,
    private readonly todos?: TodoRepository
  ) {}

  copy(weekStart: string, date?: string): { text: string; copied: true } {
    const summary = this.summaries.get(weekStart)
    if (!summary) throw new AppError(ERROR_CODES.NOT_FOUND_002)
    let todoDates: Record<string, string> | undefined
    if (date) {
      todoDates = {}
      for (const todo of this.todos?.listAll() ?? []) todoDates[todo.id] = todo.todoDate
    }
    const text = buildSummaryCopyText(summary, { date, todoDates })
    try {
      this.writeText(text)
    } catch {
      throw new AppError(ERROR_CODES.IO_001, '复制失败，可手动选中复制')
    }
    return { text, copied: true }
  }
}
