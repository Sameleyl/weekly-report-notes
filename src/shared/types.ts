import type { ErrorPayload } from './errors'

export type TodoStatus = 'open' | 'done'
export type SummaryGenerationType = 'auto' | 'manual'

export interface TodoDTO {
  id: string
  content: string
  status: TodoStatus
  todoDate: string
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

export interface SummaryItemDTO {
  todoId: string
  content: string
  status: TodoStatus
  completedAt: number | null
  sortOrder: number
}

export interface WeeklySummaryDTO {
  id: string
  weekStart: string
  weekEnd: string
  note: string
  generationType: SummaryGenerationType
  generatedAt: number
  updatedAt: number
  completed: SummaryItemDTO[]
  unfinished: SummaryItemDTO[]
  counts: { completed: number; unfinished: number }
}

export interface SummaryMetaDTO {
  weekStart: string
  weekEnd: string
  generatedAt: number
  generationType: SummaryGenerationType
  notePreview: string
  total: number
  completedCount: number
  unfinishedCount: number
}

export interface ReminderPayloadDTO {
  date: string
  todayNew: TodoDTO[]
  openItems: TodoDTO[]
  isNonWorkday: boolean
}

export interface SettingsDTO {
  autoLaunch: boolean
  remindersEnabled: boolean
  appVersion: string
  dbPath: string
  holidayYears: number[]
}

export type Envelope<T> = { ok: true; data: T } | { ok: false; error: ErrorPayload }

export interface TodoListInput {
  filter: 'day' | 'open' | 'all'
  date?: string
  status?: TodoStatus
}

export interface TodoCreateInput {
  content: string
  todoDate?: string
}

export interface TodoUpdateInput {
  id: string
  content: string
}

export interface TodoDeleteInput {
  id: string
}

export interface TodoSetStatusInput {
  id: string
  completed: boolean
}

export interface ReminderGetPayloadInput {
  date?: string
}

export interface SummaryWeekInput {
  weekStart?: string
}

export interface SummaryNoteInput {
  weekStart: string
  note: string
}

export interface HolidayListInput {
  year: number
}

export interface HolidayImportInput {
  jsonText: string
}

export interface IpcContract {
  'todo:list': { input: TodoListInput; output: TodoDTO[] }
  'todo:create': { input: TodoCreateInput; output: TodoDTO }
  'todo:update': { input: TodoUpdateInput; output: TodoDTO }
  'todo:delete': { input: TodoDeleteInput; output: { id: string; deleted: true } }
  'todo:setStatus': { input: TodoSetStatusInput; output: TodoDTO }
  'reminder:getPayload': { input: ReminderGetPayloadInput; output: ReminderPayloadDTO }
  'summary:get': { input: SummaryWeekInput; output: WeeklySummaryDTO | null }
  'summary:generateManual': { input: SummaryWeekInput; output: WeeklySummaryDTO }
  'summary:updateNote': { input: SummaryNoteInput; output: WeeklySummaryDTO }
  'summary:list': { input: undefined; output: SummaryMetaDTO[] }
  'summary:copy': { input: { weekStart: string }; output: { text: string; copied: true } }
  'settings:get': { input: undefined; output: SettingsDTO }
  'settings:setAutoLaunch': { input: { enabled: boolean }; output: { enabled: boolean; effective: boolean } }
  'settings:setRemindersEnabled': { input: { enabled: boolean }; output: { enabled: boolean } }
  'settings:quit': { input: undefined; output: { accepted: true } }
  'holiday:list': { input: HolidayListInput; output: { year: number; days: { date: string; name: string }[] } }
  'holiday:import': { input: HolidayImportInput; output: { imported: number; years: number[] } }
}

export type IpcChannel = keyof IpcContract
export type IpcInput<C extends IpcChannel> = IpcContract[C]['input']
export type IpcOutput<C extends IpcChannel> = IpcContract[C]['output']

/** 17 个 IPC 通道白名单（与 design §6 一一对应，顺序与契约表一致） */
export const IPC_CHANNELS = [
  'todo:list',
  'todo:create',
  'todo:update',
  'todo:delete',
  'todo:setStatus',
  'reminder:getPayload',
  'summary:get',
  'summary:generateManual',
  'summary:updateNote',
  'summary:list',
  'summary:copy',
  'settings:get',
  'settings:setAutoLaunch',
  'settings:setRemindersEnabled',
  'settings:quit',
  'holiday:list',
  'holiday:import'
] as const satisfies readonly IpcChannel[]

export interface TodoChangedPayload {
  reason: 'create' | 'update' | 'delete' | 'status'
  todoId?: string
}

export interface SummaryChangedPayload {
  weekStart: string
}

export interface ReminderOpenPayload {
  date: string
}

export const APP_EVENTS = ['todo:changed', 'summary:changed', 'reminder:open'] as const
export type AppEvent = (typeof APP_EVENTS)[number]

export interface DesktopApi {
  invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<Envelope<IpcOutput<C>>>
  on(event: AppEvent, listener: (payload: unknown) => void): () => void
  off(event: AppEvent): void
}
