import { handle } from '../handle'
import { validateDailyReportGet, validateDailyReportList, validateDailyReportSave } from '../validate'
import type { DailyReportService } from '../../services/dailyReportService'

export function registerDailyReportChannels(dailyReports: DailyReportService): void {
  handle('dailyReport:get', validateDailyReportGet, (input) => dailyReports.get(input.date))
  handle('dailyReport:save', validateDailyReportSave, (input) => dailyReports.save(input))
  handle('dailyReport:list', validateDailyReportList, (input) => dailyReports.listRange(input))
}
