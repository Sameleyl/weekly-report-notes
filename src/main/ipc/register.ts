import type { HolidayService } from '../services/holidayService'
import type { ReminderRuleService } from '../services/reminderRuleService'
import type { DailyReportService } from '../services/dailyReportService'
import type { SummaryCopyService } from '../services/summaryCopyService'
import type { SummaryService } from '../services/summaryService'
import type { TodoService } from '../services/todoService'
import { registerDailyReportChannels } from './channels/dailyReport'
import { registerHolidayChannels } from './channels/holiday'
import { registerPetChannels } from './channels/pet'
import { registerReminderChannels } from './channels/reminder'
import { registerSettingsChannels, type SettingsChannelDeps } from './channels/settings'
import { registerSummaryChannels } from './channels/summary'
import { registerTodoChannels } from './channels/todo'
import { registerWindowChannels } from './channels/window'
import type { PetWindowManager } from '../pet/PetWindowManager'
import type { PetDirector } from '../pet/director/PetDirector'

export interface IpcDependencies extends SettingsChannelDeps {
  todos: TodoService
  summaries: SummaryService
  summaryCopy: SummaryCopyService
  dailyReports: DailyReportService
  holidays: HolidayService
  reminderRules: ReminderRuleService
  pet: { manager: PetWindowManager; director: PetDirector }
}

/** 注册业务 IPC 通道与自定义标题栏窗口控制。 */
export function registerIpc(deps: IpcDependencies): void {
  registerTodoChannels(deps.todos)
  registerDailyReportChannels(deps.dailyReports)
  registerSummaryChannels(deps.summaries, deps.summaryCopy)
  registerSettingsChannels(deps)
  registerHolidayChannels(deps.holidays)
  registerWindowChannels()
  registerReminderChannels({ rules: deps.reminderRules })
  registerPetChannels(deps.pet)
}
