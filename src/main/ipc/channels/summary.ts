import { handle } from '../handle'
import {
  validateNoInput,
  validateSummaryCopy,
  validateSummaryUpdateNote,
  validateSummaryWeek
} from '../validate'
import type { SummaryService } from '../../services/summaryService'
import type { SummaryCopyService } from '../../services/summaryCopyService'

export function registerSummaryChannels(summaries: SummaryService, summaryCopy: SummaryCopyService): void {
  handle('summary:get', validateSummaryWeek, (input) => summaries.get(input.weekStart))
  handle('summary:generateManual', validateSummaryWeek, (input) => summaries.generate(input.weekStart, 'manual'))
  handle('summary:updateNote', validateSummaryUpdateNote, (input) => summaries.updateNote(input.weekStart, input.note))
  handle('summary:list', validateNoInput, () => summaries.list())
  handle('summary:copy', validateSummaryCopy, (input) => summaryCopy.copy(input.weekStart, input.date))
}
