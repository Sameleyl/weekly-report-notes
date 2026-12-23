import { AppError, ERROR_CODES } from '../../shared/errors'
import { dayOfWeek } from '../../shared/dateWeek'
import type { WeeklySummaryDTO } from '../../shared/types'

const EMPTY_TEXT = '（无）'
const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function shortDate(iso: string): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`
}

function weekdayLabel(iso: string): string {
  return WEEKDAY_LABELS[dayOfWeek(iso) % 7]
}

export interface SummaryCopyOptions {
  /** 指定某一天时只复制该日的日报内容。 */
  date?: string
}

/** 纯文本复制：指定日期输出该日日报；不指定则按日期顺序拼接整周日报。 */
export function buildSummaryCopyText(summary: WeeklySummaryDTO, options: SummaryCopyOptions = {}): string {
  const date = options.date
  if (date) {
    const day = summary.days.find((item) => item.date === date)
    const content = day?.content?.trim()
    return content ? content : EMPTY_TEXT
  }

  const filled = summary.days.filter((day) => day.content !== null)
  if (filled.length === 0) return EMPTY_TEXT
  return filled
    .map((day) => `【${shortDate(day.date)} ${weekdayLabel(day.date)}】\n${day.content}`)
    .join('\n\n')
}

interface WeeklySummaryServiceLike {
  get(weekStart?: string): WeeklySummaryDTO
}

export class SummaryCopyService {
  constructor(
    private readonly summaries: WeeklySummaryServiceLike,
    private readonly writeText: (text: string) => void
  ) {}

  copy(weekStart: string, date?: string): { text: string; copied: true } {
    const summary = this.summaries.get(weekStart)
    const text = buildSummaryCopyText(summary, { date })
    try {
      this.writeText(text)
    } catch {
      throw new AppError(ERROR_CODES.IO_001, '复制失败，可手动选中复制')
    }
    return { text, copied: true }
  }
}
