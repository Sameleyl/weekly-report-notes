import { AppError, ERROR_CODES } from '../../shared/errors'
import { isValidDateString, weekStartOf } from '../../shared/dateWeek'
import type { DailyReportDTO } from '../../shared/types'
import type { DailyReportRepository } from '../repositories/dailyReportRepository'
import type { BroadcastFn } from './broadcast'

export const MAX_DAILY_REPORT_LENGTH = 5000

function requireDate(value: unknown): string {
  if (!isValidDateString(value)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, '日期必须为合法 YYYY-MM-DD')
  }
  return value
}

export class DailyReportService {
  constructor(
    private readonly reports: DailyReportRepository,
    private readonly broadcast: BroadcastFn,
    private readonly clock: () => number = Date.now
  ) {}

  get(dateInput: string): DailyReportDTO | null {
    const date = requireDate(dateInput)
    return this.reports.get(date) ?? null
  }

  /** 保存日报；内容去空白后为空则删除该日日报并返回 null。 */
  save(input: { date: string; content: string }): DailyReportDTO | null {
    const date = requireDate(input.date)
    if (typeof input.content !== 'string') {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'content 必须为字符串')
    }
    const content = input.content.trim()
    if (content.length > MAX_DAILY_REPORT_LENGTH) {
      throw new AppError(ERROR_CODES.VALIDATION_001, `日报内容不能超过 ${MAX_DAILY_REPORT_LENGTH} 字`)
    }
    const now = this.clock()
    if (!content) {
      this.reports.delete(date)
    } else {
      this.reports.upsert({ date, content, now })
    }
    const weekStart = weekStartOf(date)
    this.broadcast('dailyReport:changed', { date, weekStart })
    this.broadcast('summary:changed', { weekStart })
    return this.reports.get(date) ?? null
  }

  listRange(input: { startDate: string; endDate: string }): DailyReportDTO[] {
    const startDate = requireDate(input.startDate)
    const endDate = requireDate(input.endDate)
    if (startDate > endDate) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'startDate 不能晚于 endDate')
    }
    return this.reports.listRange(startDate, endDate)
  }
}
