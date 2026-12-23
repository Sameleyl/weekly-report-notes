import { handle } from '../handle'
import { validateNoInput, validateSummaryCopy, validateSummaryWeek } from '../validate'
import type { SummaryService } from '../../services/summaryService'
import type { SummaryCopyService } from '../../services/summaryCopyService'

export function registerSummaryChannels(summaries: SummaryService, summaryCopy: SummaryCopyService): void {
  handle('summary:get', validateSummaryWeek, (input) => summaries.get(input.weekStart))
  handle('summary:list', validateNoInput, () => summaries.list())
  handle('summary:copy', validateSummaryCopy, (input) => summaryCopy.copy(input.weekStart, input.date))
}
