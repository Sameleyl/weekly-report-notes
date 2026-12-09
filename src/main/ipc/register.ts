import type { HolidayService } from '../services/holidayService'
import type { ReminderPayloadService } from '../services/reminderPayloadService'
import type { SummaryCopyService } from '../services/summaryCopyService'
import type { SummaryService } from '../services/summaryService'
import type { TodoService } from '../services/todoService'
import { registerHolidayChannels } from './channels/holiday'
import { registerReminderChannels } from './channels/reminder'
import { registerSettingsChannels, type SettingsChannelDeps } from './channels/settings'
import { registerSummaryChannels } from './channels/summary'
import { registerTodoChannels } from './channels/todo'

export interface IpcDependencies extends SettingsChannelDeps {
  todos: TodoService
  reminders: ReminderPayloadService
  summaries: SummaryService
  summaryCopy: SummaryCopyService
  holidays: HolidayService
}

/** 注册 17 个 IPC 通道（与 design §6 一一对应）。 */
export function registerIpc(deps: IpcDependencies): void {
  registerTodoChannels(deps.todos)
  registerReminderChannels(deps.reminders)
  registerSummaryChannels(deps.summaries, deps.summaryCopy)
  registerSettingsChannels(deps)
  registerHolidayChannels(deps.holidays)
}
