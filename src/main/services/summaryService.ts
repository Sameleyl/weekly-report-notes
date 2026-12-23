import { AppError, ERROR_CODES } from '../../shared/errors'
import {
  addDays,
  currentWeekStart,
  isValidDateString,
  isMonday,
  weekEndOf,
  weekStartOf
} from '../../shared/dateWeek'
import type {
  DailyReportDTO,
  SummaryGenerationType,
  SummaryMetaDTO,
  WeeklySummaryDTO,
  WeeklySummaryDayDTO
} from '../../shared/types'
import type { DailyReportRepository } from '../repositories/dailyReportRepository'
import type { BroadcastFn } from './broadcast'

const WEEK_DAY_COUNT = 5

function toDayMap(reports: DailyReportDTO[]): Map<string, DailyReportDTO> {
  const map = new Map<string, DailyReportDTO>()
  for (const report of reports) map.set(report.date, report)
  return map
}

function buildWeekDays(weekStart: string, reports: DailyReportDTO[]): WeeklySummaryDayDTO[] {
  const byDate = toDayMap(reports)
  return Array.from({ length: WEEK_DAY_COUNT }, (_, index) => {
    const date = addDays(weekStart, index)
    const report = byDate.get(date)
    return {
      date,
      content: report?.content ?? null,
      updatedAt: report?.updatedAt ?? null
    }
  })
}

/** 周汇总：根据周一至周五的历史每日日报聚合展示与复制，不再依赖待办。 */
export class SummaryService {
  constructor(
    private readonly reports: DailyReportRepository,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now
  ) {}

  /**
   * 触发一次周汇总刷新（定时任务/托盘手动触发）。
   * 汇总内容实时派生自日报，这里只做参数校验并广播刷新事件。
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
    const groups = new Map<string, DailyReportDTO[]>()
    for (const report of this.reports.listAll()) {
      const weekStart = weekStartOf(report.date)
      const bucket = groups.get(weekStart)
      if (bucket) bucket.push(report)
      else groups.set(weekStart, [report])
    }
    return [...groups.entries()]
      .map(([weekStart, reports]) => ({
        weekStart,
        weekEnd: weekEndOf(weekStart),
        reportCount: reports.length,
        updatedAt: reports.reduce((max, report) => Math.max(max, report.updatedAt), 0)
      }))
      .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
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
    const days = buildWeekDays(weekStart, reports)
    return {
      weekStart,
      weekEnd,
      days,
      reportCount: days.filter((day) => day.content !== null).length,
      updatedAt: reports.reduce((max, report) => Math.max(max, report.updatedAt), 0)
    }
  }
}
