import { AppError, type ErrorCode } from '../../shared/errors'
import type {
  AppEvent,
  HolidayImportInput,
  HolidayListInput,
  IpcChannel,
  IpcInput,
  IpcOutput,
  PetBubbleMode,
  PetInstanceViewDTO,
  PetIntentType,
  ReminderRuleDTO,
  ReminderRuleInput,
  SummaryNoteInput,
  SummaryWeekInput,
  TodoCreateInput,
  TodoDeleteInput,
  TodoListInput,
  TodoSetStatusInput,
  TodoUpdateInput,
  WidgetStatePatch
} from '../../shared/types'
import { toast } from './toast'

export { AppError }
export type { ErrorCode }

export async function invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<IpcOutput<C>> {
  const result = await window.desktop.invoke(channel, payload)
  if (result.ok) return result.data
  throw new AppError(result.error.code, result.error.message, result.error.details)
}

/** 统一错误提示：字段校验错误交给调用方就地提示，其余走 Toast。 */
export function reportError(error: unknown): void {
  if (error instanceof AppError && (error.code === 'ERR_VALIDATION_001' || error.code === 'ERR_VALIDATION_002')) {
    return
  }
  toast.error(error instanceof AppError ? error.message : '操作失败，请重试')
}

export function errorCodeOf(error: unknown): ErrorCode | null {
  return error instanceof AppError ? error.code : null
}

export function subscribe(event: AppEvent, listener: (payload: unknown) => void): () => void {
  return window.desktop.on(event, listener)
}

export const api = {
  listTodos: (input: TodoListInput) => invoke('todo:list', input),
  createTodo: (input: TodoCreateInput) => invoke('todo:create', input),
  updateTodo: (input: TodoUpdateInput) => invoke('todo:update', input),
  deleteTodo: (input: TodoDeleteInput) => invoke('todo:delete', input),
  setTodoStatus: (input: TodoSetStatusInput) => invoke('todo:setStatus', input),

  getSummary: (input: SummaryWeekInput) => invoke('summary:get', input),
  generateSummary: (input: SummaryWeekInput) => invoke('summary:generateManual', input),
  updateSummaryNote: (input: SummaryNoteInput) => invoke('summary:updateNote', input),
  listSummaries: () => invoke('summary:list', undefined),
  copySummary: (weekStart: string) => invoke('summary:copy', { weekStart }),

  getSettings: () => invoke('settings:get', undefined),
  setAutoLaunch: (enabled: boolean) => invoke('settings:setAutoLaunch', { enabled }),
  setRemindersEnabled: (enabled: boolean) => invoke('settings:setRemindersEnabled', { enabled }),
  setWidgetShortcut: (accelerator: string) => invoke('settings:setWidgetShortcut', { accelerator }),
  setPetPack: (packId: string) => invoke('settings:setPetPack', { packId }),
  setPetBubbleMode: (mode: PetBubbleMode) => invoke('settings:setPetBubbleMode', { mode }),
  quitApp: () => invoke('settings:quit', undefined),

  listHolidays: (input: HolidayListInput) => invoke('holiday:list', input),
  importHolidays: (input: HolidayImportInput) => invoke('holiday:import', input),

  minimizeWindow: () => invoke('window:minimize', undefined),
  toggleMaximize: () => invoke('window:toggleMaximize', undefined),
  closeWindow: () => invoke('window:close', undefined),

  listReminderRules: (): Promise<ReminderRuleDTO[]> => invoke('reminder:listRules', undefined),
  saveReminderRule: (input: ReminderRuleInput): Promise<ReminderRuleDTO> =>
    invoke('reminder:saveRule', input),
  deleteReminderRule: (id: string): Promise<{ id: string; deleted: true }> =>
    invoke('reminder:deleteRule', { id }),

  getWidgetState: () => invoke('widget:getState', undefined),
  setWidgetState: (patch: WidgetStatePatch) => invoke('widget:setState', patch),
  openMainWindow: () => invoke('widget:openMain', undefined),

  getPetSnapshot: (instanceId: string): Promise<PetInstanceViewDTO> => invoke('pet:getSnapshot', { instanceId }),
  setPetIgnoreMouse: (instanceId: string, ignore: boolean) =>
    invoke('pet:setIgnoreMouse', { instanceId, ignore }),
  petDrag: (input: {
    instanceId: string
    phase: 'start' | 'move' | 'end'
    screenX: number
    screenY: number
  }) => invoke('pet:drag', input),
  petIntent: (input: { instanceId: string; type: PetIntentType; todoId?: string }) =>
    invoke('pet:intent', input)
}
