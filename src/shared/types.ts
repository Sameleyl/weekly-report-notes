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
  widgetShortcut: string
  widgetShortcutRegistered: boolean
}

/** 待办提醒规则（列表/保存返回值）。 */
export interface ReminderRuleDTO {
  id: string
  weekdays: number[]
  startTime: string
  endTime: string
  fireTimes: string[]
  enabled: boolean
}

/** 待办提醒规则保存入参；`id` 缺省=新增。 */
export interface ReminderRuleInput {
  id?: string
  weekdays: number[]
  startTime: string
  endTime: string
  fireTimes: string[]
  enabled: boolean
}

/** 桌面组件形态：浮标（宠物态）或完整卡片。 */
export type WidgetForm = 'pet' | 'card'

/** 浮标固定像素尺寸（主进程窗口与渲染层共用同一常量）。 */
export const PET_FORM_SIZE = 56

/** 桌面待办组件窗口状态（仅展示配置，复用既有 Todo 数据）。 */
export interface WidgetStateDTO {
  x: number
  y: number
  width: number
  opacity: number
  visible: boolean
  pinned: boolean
  /** 当前形态；仅运行期内存态，不持久化（每次启动恒为 pet）。 */
  form: WidgetForm
}

/** 数值/显隐/置顶补丁；形态切换走独立通道 `widget:setForm`，不由本补丁携带。 */
export type WidgetStatePatch = Partial<Omit<WidgetStateDTO, 'form'>>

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
  'summary:get': { input: SummaryWeekInput; output: WeeklySummaryDTO | null }
  'summary:generateManual': { input: SummaryWeekInput; output: WeeklySummaryDTO }
  'summary:updateNote': { input: SummaryNoteInput; output: WeeklySummaryDTO }
  'summary:list': { input: undefined; output: SummaryMetaDTO[] }
  'summary:copy': { input: { weekStart: string }; output: { text: string; copied: true } }
  'settings:get': { input: undefined; output: SettingsDTO }
  'settings:setAutoLaunch': { input: { enabled: boolean }; output: { enabled: boolean; effective: boolean } }
  'settings:setRemindersEnabled': { input: { enabled: boolean }; output: { enabled: boolean } }
  'settings:setWidgetShortcut': { input: { accelerator: string }; output: { accelerator: string; registered: boolean } }
  'settings:quit': { input: undefined; output: { accepted: true } }
  'holiday:list': { input: HolidayListInput; output: { year: number; days: { date: string; name: string }[] } }
  'holiday:import': { input: HolidayImportInput; output: { imported: number; years: number[] } }
  'window:minimize': { input: undefined; output: { minimized: true } }
  'window:toggleMaximize': { input: undefined; output: { maximized: boolean } }
  'window:close': { input: undefined; output: { closed: true } }
  'reminder:get': { input: undefined; output: ReminderPayloadDTO }
  'reminder:open': { input: undefined; output: { opened: true } }
  'reminder:listRules': { input: undefined; output: ReminderRuleDTO[] }
  'reminder:saveRule': { input: ReminderRuleInput; output: ReminderRuleDTO }
  'reminder:deleteRule': { input: { id: string }; output: { id: string; deleted: true } }
  'widget:getState': { input: undefined; output: WidgetStateDTO }
  'widget:setState': { input: WidgetStatePatch; output: WidgetStateDTO }
  'widget:setForm': { input: { form: WidgetForm }; output: WidgetStateDTO }
  'widget:openMain': { input: undefined; output: { opened: true } }
}

export type IpcChannel = keyof IpcContract
export type IpcInput<C extends IpcChannel> = IpcContract[C]['input']
export type IpcOutput<C extends IpcChannel> = IpcContract[C]['output']

/** IPC 通道白名单（待办/汇总/设置/节假日/窗口控制） */
export const IPC_CHANNELS = [
  'todo:list',
  'todo:create',
  'todo:update',
  'todo:delete',
  'todo:setStatus',
  'summary:get',
  'summary:generateManual',
  'summary:updateNote',
  'summary:list',
  'summary:copy',
  'settings:get',
  'settings:setAutoLaunch',
  'settings:setRemindersEnabled',
  'settings:setWidgetShortcut',
  'settings:quit',
  'holiday:list',
  'holiday:import',
  'window:minimize',
  'window:toggleMaximize',
  'window:close',
  'reminder:get',
  'reminder:open',
  'reminder:listRules',
  'reminder:saveRule',
  'reminder:deleteRule',
  'widget:getState',
  'widget:setState',
  'widget:setForm',
  'widget:openMain'
] as const satisfies readonly IpcChannel[]

export interface TodoChangedPayload {
  reason: 'create' | 'update' | 'delete' | 'status'
  todoId?: string
}

export interface SummaryChangedPayload {
  weekStart: string
}

export interface WidgetFormChangedPayload {
  form: WidgetForm
}

export const APP_EVENTS = ['todo:changed', 'summary:changed', 'widget:form-changed'] as const
export type AppEvent = (typeof APP_EVENTS)[number]

export interface DesktopApi {
  invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<Envelope<IpcOutput<C>>>
  on(event: AppEvent, listener: (payload: unknown) => void): () => void
  off(event: AppEvent): void
}
