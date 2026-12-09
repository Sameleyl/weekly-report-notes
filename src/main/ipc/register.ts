import type { HolidayService } from '../services/holidayService'
import type { SummaryCopyService } from '../services/summaryCopyService'
import type { SummaryService } from '../services/summaryService'
import type { TodoService } from '../services/todoService'
import { registerHolidayChannels } from './channels/holiday'
import { registerSettingsChannels, type SettingsChannelDeps } from './channels/settings'
import { registerSummaryChannels } from './channels/summary'
import { registerTodoChannels } from './channels/todo'
import { registerWindowChannels } from './channels/window'

export interface IpcDependencies extends SettingsChannelDeps {
  todos: TodoService
  summaries: SummaryService
  summaryCopy: SummaryCopyService
  holidays: HolidayService
}

/** 注册业务 IPC 通道与自定义标题栏窗口控制。 */
export function registerIpc(deps: IpcDependencies): void {
  registerTodoChannels(deps.todos)
  registerSummaryChannels(deps.summaries, deps.summaryCopy)
  registerSettingsChannels(deps)
  registerHolidayChannels(deps.holidays)
  registerWindowChannels()
}
