import { AppError, ERROR_CODES } from '../../shared/errors'
import type { WeeklySummaryDTO } from '../../shared/types'
import type { SummaryService } from './summaryService'

const EMPTY_GROUP_TEXT = '（无）'

/** design D14：纯文本复制格式；空组写“（无）”，空备注省略整个【备注】段。 */
export function buildSummaryCopyText(summary: WeeklySummaryDTO): string {
  const lines: string[] = ['【本周已完成】']
  if (summary.completed.length === 0) {
    lines.push(EMPTY_GROUP_TEXT)
  } else {
    summary.completed.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }

  lines.push('', '【本周未完成】')
  if (summary.unfinished.length === 0) {
    lines.push(EMPTY_GROUP_TEXT)
  } else {
    summary.unfinished.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }

  if (summary.note.trim()) {
    lines.push('', '【备注】', summary.note)
  }

  return lines.join('\n')
}

export class SummaryCopyService {
  constructor(
    private readonly summaries: SummaryService,
    private readonly writeText: (text: string) => void
  ) {}

  copy(weekStart: string): { text: string; copied: true } {
    const summary = this.summaries.get(weekStart)
    if (!summary) throw new AppError(ERROR_CODES.NOT_FOUND_002)
    const text = buildSummaryCopyText(summary)
    try {
      this.writeText(text)
    } catch {
      throw new AppError(ERROR_CODES.IO_001, '复制失败，可手动选中复制')
    }
    return { text, copied: true }
  }
}
