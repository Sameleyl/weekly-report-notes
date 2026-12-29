import { AppError, ERROR_CODES } from '../../shared/errors'
import {
  addDays,
  currentWeekStart,
  formatLocalDate,
  isValidDateString,
  isMonday,
  isWeekend,
  parseDateParts,
  weekEndOf,
  weekStartOf
} from '../../shared/dateWeek'
import type {
  AgentWorkLogDTO,
  DailyReportDTO,
  SummaryGenerationType,
  SummaryMetaDTO,
  TodoDTO,
  WeeklySummaryDTO,
  WeeklySummaryDayDTO
} from '../../shared/types'
import type { AgentWorkRepository } from '../repositories/agentWorkRepository'
import type { DailyReportRepository } from '../repositories/dailyReportRepository'
import type { TodoRepository } from '../repositories/todoRepository'
import type { BroadcastFn } from './broadcast'

const WEEK_DAY_COUNT = 5

type CompletedTodoDTO = TodoDTO & { completedAt: number }
type CompletedTodoSource = Pick<TodoRepository, 'listCompletedBetween' | 'listAll'>

function localDayStart(date: string): number {
  const parts = parseDateParts(date)
  if (!parts) throw new Error(`非法日期：${date}`)
  return new Date(parts.year, parts.month - 1, parts.day).getTime()
}

function hasCompletion(todo: TodoDTO): todo is CompletedTodoDTO {
  return todo.status === 'done' && todo.completedAt !== null
}

function collectDays(reports: DailyReportDTO[], todos: TodoDTO[], logs: AgentWorkLogDTO[] = []): Map<string, WeeklySummaryDayDTO> {
  const days = new Map<string, WeeklySummaryDayDTO>()
  for (const report of reports) {
    if (!report.content.trim() || isWeekend(report.date)) continue
    days.set(report.date, { date: report.date, source: 'manual', content: report.content, updatedAt: report.updatedAt })
  }
  const byCompletionDate = new Map<string, CompletedTodoDTO[]>()
  for (const todo of todos) {
    if (!hasCompletion(todo)) continue
    const date = formatLocalDate(new Date(todo.completedAt))
    if (days.has(date) || isWeekend(date)) continue
    const bucket = byCompletionDate.get(date)
    if (bucket) bucket.push(todo)
    else byCompletionDate.set(date, [todo])
  }
  for (const [date, items] of byCompletionDate) {
    items.sort((a, b) => a.completedAt - b.completedAt || a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    days.set(date, {
      date,
      source: 'auto',
      content: ['已完成：', ...items.map((item, index) => `${index + 1}. ${item.content}`)].join('\n'),
      updatedAt: items.reduce((max, item) => Math.max(max, item.updatedAt), 0)
    })
  }
  const logsByDate = new Map<string, AgentWorkLogDTO[]>()
  for (const log of logs) {
    if (isWeekend(log.date) || days.get(log.date)?.source === 'manual') continue
    const bucket = logsByDate.get(log.date) ?? []
    bucket.push(log)
    logsByDate.set(log.date, bucket)
  }
  for (const [date, entries] of logsByDate) {
    const previous = days.get(date)
    const agentText = ['Agent 工作记录：', ...entries.map((entry, index) => `${index + 1}. [${entry.project} · ${entry.source}] ${entry.content}`)].join('\n')
    days.set(date, {
      date, source: 'auto',
      content: [previous?.content, agentText].filter(Boolean).join('\n\n'),
      updatedAt: Math.max(previous?.updatedAt ?? 0, ...entries.map((entry) => entry.createdAt))
    })
  }
  return days
}

/** 周一至周五按日聚合；未保存日报时按实际完成日期生成只读回退内容。 */
export class SummaryService {
  constructor(
    private readonly reports: DailyReportRepository,
    private readonly todos: CompletedTodoSource,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now,
    private readonly agentLogs?: Pick<AgentWorkRepository, 'listRange' | 'listAll'>
  ) {}

  /**
   * 触发一次周汇总刷新（定时任务/托盘手动触发）。
   * 汇总内容实时派生自手写日报和已完成待办，不写入日报表。
   */
  generate(weekStartInput: string | undefined, _trigger?: SummaryGenerationType): WeeklySummaryDTO {
    const weekStart = this.resolveWeekStart(weekStartInput)
    if (weekStart > currentWeekStart(new Date(this.clock()))) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 不能晚于本周一')
    }
    this.broadcast('summary:changed', { weekStart })
    return this.buildSummary(weekStart)
  }

  get(weekStartInput?: string): WeeklySummaryDTO {
    const weekStart = this.resolveWeekStart(weekStartInput)
    return this.buildSummary(weekStart)
  }

  list(): SummaryMetaDTO[] {
    const weeks = new Map<string, SummaryMetaDTO>()
    for (const day of collectDays(this.reports.listAll(), this.todos.listAll('done'), this.agentLogs?.listAll()).values()) {
      const weekStart = weekStartOf(day.date)
      const week = weeks.get(weekStart)
      if (week) {
        week.reportCount++
        week.updatedAt = Math.max(week.updatedAt, day.updatedAt ?? 0)
      } else {
        weeks.set(weekStart, {
          weekStart,
          weekEnd: weekEndOf(weekStart),
          reportCount: 1,
          updatedAt: day.updatedAt ?? 0
        })
      }
    }
    return [...weeks.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart))
  }

  private resolveWeekStart(input?: string): string {
    const weekStart = input ?? currentWeekStart(new Date(this.clock()))
    if (!isValidDateString(weekStart) || !isMonday(weekStart)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为合法周一日期')
    }
    return weekStart
  }

  private buildSummary(weekStart: string): WeeklySummaryDTO {
    const weekEnd = weekEndOf(weekStart)
    const reports = this.reports.listRange(weekStart, weekEnd)
    const todos = this.todos.listCompletedBetween(localDayStart(weekStart), localDayStart(addDays(weekEnd, 1)))
    const byDate = collectDays(reports, todos, this.agentLogs?.listRange(weekStart, weekEnd))
    const days = Array.from({ length: WEEK_DAY_COUNT }, (_, index): WeeklySummaryDayDTO => {
      const date = addDays(weekStart, index)
      return byDate.get(date) ?? { date, source: null, content: null, updatedAt: null }
    })
    return {
      weekStart,
      weekEnd,
      days,
      reportCount: days.filter((day) => day.content !== null).length,
      updatedAt: days.reduce((max, day) => Math.max(max, day.updatedAt ?? 0), 0)
    }
  }
}
