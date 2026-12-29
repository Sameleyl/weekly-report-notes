import { createHash, randomUUID } from 'node:crypto'
import { addDays, isValidDateString, parseDateParts, todayLocal, weekStartOf } from '../../shared/dateWeek'
import type { AgentDailyContextDTO, AgentWorkLogDTO } from '../../shared/types'
import type { AgentWorkRepository } from '../repositories/agentWorkRepository'
import type { TodoRepository } from '../repositories/todoRepository'
import type { BroadcastFn } from './broadcast'

function dayStart(date: string): number {
  const { year, month, day } = parseDateParts(date)!
  return new Date(year, month - 1, day).getTime()
}

export function requireText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new Error(`${label} 必须为 1–${max} 字的字符串`)
  }
  return value.trim()
}

export class AgentWorkService {
  constructor(
    private readonly repository: AgentWorkRepository,
    private readonly todos: Pick<TodoRepository, 'listCompletedBetween'>,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now
  ) {}

  date(input?: unknown): string {
    const today = todayLocal(new Date(this.clock()))
    const value = input === undefined ? today : input
    if (!isValidDateString(value) || value > today) throw new Error('日期须为合法 YYYY-MM-DD，不能晚于本机今天')
    return value
  }

  append(input: Record<string, unknown>): { log: AgentWorkLogDTO; inserted: boolean } {
    const date = this.date(input.date)
    const row = {
      id: randomUUID(), date,
      source: requireText(input.source, 'source', 80),
      project: requireText(input.project, 'project', 120),
      content: requireText(input.content, 'content', 1500),
      createdAt: this.clock()
    }
    const result = this.repository.append(row)
    if (result.inserted) this.changed(date)
    return result
  }

  context(input?: unknown): AgentDailyContextDTO {
    const date = this.date(input)
    const logs = this.repository.listRange(date, date)
    const completedTodos = this.todos.listCompletedBetween(dayStart(date), dayStart(addDays(date, 1)))
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(({ id, content, completedAt }) => ({ id, content, completedAt }))
    const revision = createHash('sha256').update(JSON.stringify({ logs, completedTodos })).digest('hex')
    const draft = this.repository.getDraft(date)
    return { date, logs, completedTodos, revision, draft, draftStale: !!draft && draft.revision !== revision }
  }

  saveDraft(input: Record<string, unknown>): { date: string; saved: true } {
    const context = this.context(input.date)
    if (input.revision !== context.revision) throw new Error('工作记录或待办已经变化，请重新获取上下文再整理')
    if (!context.logs.length && !context.completedTodos.length) throw new Error('没有可汇总的工作记录或已完成待办')
    const content = requireText(input.content, 'content', 5000)
    this.repository.saveDraft({ date: context.date, content, revision: context.revision, updatedAt: this.clock() })
    this.changed(context.date)
    return { date: context.date, saved: true }
  }

  remove(dateInput: unknown, idInput: unknown): { removed: boolean } {
    const date = this.date(dateInput)
    const id = requireText(idInput, 'id', 80)
    const removed = this.repository.remove(date, id)
    if (removed) this.changed(date)
    return { removed }
  }

  private changed(date: string): void {
    const weekStart = weekStartOf(date)
    this.broadcast('dailyReport:changed', { date, weekStart })
    this.broadcast('summary:changed', { weekStart })
  }
}
