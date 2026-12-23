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
  petPackId: string
  petBubbleMode: PetBubbleMode
  petPacks: PetPackOptionDTO[]
}

export interface PetPackOptionDTO {
  id: string
  name: string
  isDefault?: boolean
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

/** 桌面待办卡片窗口状态（仅卡片语义，复用既有 Todo 数据）。 */
export interface WidgetStateDTO {
  x: number
  y: number
  width: number
  opacity: number
  visible: boolean
  pinned: boolean
}

/** 数值/显隐/置顶补丁。 */
export type WidgetStatePatch = Partial<WidgetStateDTO>

/** 宠物业务语义状态。 */
export type PetSemanticState = 'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'

/** 宠物包状态 key。 */
export type PetPackStateKey = 'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'

/** 气泡类型。 */
export type BubbleType = 'reminder' | 'todo-count' | 'no-todo' | 'todo-added' | 'todo-completed' | 'overdue'

/** 气泡展示模式：常驻 / 偶发。 */
export type PetBubbleMode = 'always' | 'occasional'

/** 宠物意图类型。 */
export type PetIntentType =
  | 'left-click'
  | 'toggle-todo'
  | 'menu-add-pet'
  | 'menu-hide-pet'
  | 'menu-quit'
  | 'menu-placeholder'
  | 'dismiss-checklist'

/** 宠物实例持久化状态。 */
export interface PetInstanceState {
  id: string
  packId: string
  position: { x: number; y: number }
  size: number
  displayId: number | null
  visible: boolean
  suspended?: boolean
}

/** 宠物子系统持久化状态（app_setting['pet_subsystem_state']）。 */
export interface PetSubsystemState {
  version: 1
  activePackId: string
  bubbleMode: PetBubbleMode
  migratedFromWidgetState: boolean
  instances: PetInstanceState[]
}

export interface PetBubbleView {
  id: string
  type: BubbleType
  text: string
  priority: number
}

export interface PetChecklistItem {
  id: string
  content: string
  todoDate: string
  overdue: boolean
}

export interface PetChecklistView {
  items: PetChecklistItem[]
  totalOpenCount: number
  truncated: boolean
}

export interface PetInstanceViewDTO {
  instanceId: string
  packId: string
  visible: boolean
  size: number
  position: { x: number; y: number }
  semanticState: PetSemanticState
  animationKey: PetPackStateKey | string
  bubble: PetBubbleView | null
  checklist: PetChecklistView | null
  canAddPet: boolean
}

export interface PetStateChangedPayload {
  instanceId: string
  state: PetInstanceViewDTO
}

/** 宠物包动画定义。 */
export interface PetPackAnimation {
  id: string
  src: string
  loop?: boolean
  next?: string
}

/** 宠物包 manifest 契约。 */
export interface PetPackManifest {
  id: string
  name: string
  version: string
  attribution: string
  defaultState: PetPackStateKey
  size: number
  /** 可选：画布高宽比（dsh-pet 画布 640×360 → 9/16 = 0.5625）；缺省 1（方形）。 */
  aspectRatio?: number
  hitRegion:
    | { x: number; y: number; width: number; height: number }
    | { alphaMask: string }
  states: Record<PetPackStateKey, { animations: PetPackAnimation[] }>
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
  'settings:setPetPack': { input: { packId: string }; output: { packId: string } }
  'settings:setPetBubbleMode': { input: { mode: PetBubbleMode }; output: { mode: PetBubbleMode } }
  'settings:quit': { input: undefined; output: { accepted: true } }
  'holiday:list': { input: HolidayListInput; output: { year: number; days: { date: string; name: string }[] } }
  'holiday:import': { input: HolidayImportInput; output: { imported: number; years: number[] } }
  'window:minimize': { input: undefined; output: { minimized: true } }
  'window:toggleMaximize': { input: undefined; output: { maximized: boolean } }
  'window:close': { input: undefined; output: { closed: true } }
  'reminder:listRules': { input: undefined; output: ReminderRuleDTO[] }
  'reminder:saveRule': { input: ReminderRuleInput; output: ReminderRuleDTO }
  'reminder:deleteRule': { input: { id: string }; output: { id: string; deleted: true } }
  'widget:getState': { input: undefined; output: WidgetStateDTO }
  'widget:setState': { input: WidgetStatePatch; output: WidgetStateDTO }
  'widget:openMain': { input: undefined; output: { opened: true } }
  'pet:getSnapshot': { input: { instanceId: string }; output: PetInstanceViewDTO }
  'pet:setIgnoreMouse': { input: { instanceId: string; ignore: boolean }; output: { applied: boolean } }
  'pet:drag': {
    input: { instanceId: string; phase: 'start' | 'move' | 'end'; screenX: number; screenY: number }
    output: { x: number; y: number }
  }
  'pet:intent': { input: { instanceId: string; type: PetIntentType; todoId?: string }; output: { accepted: boolean } }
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
  'settings:setPetPack',
  'settings:setPetBubbleMode',
  'settings:quit',
  'holiday:list',
  'holiday:import',
  'window:minimize',
  'window:toggleMaximize',
  'window:close',
  'reminder:listRules',
  'reminder:saveRule',
  'reminder:deleteRule',
  'widget:getState',
  'widget:setState',
  'widget:openMain',
  'pet:getSnapshot',
  'pet:setIgnoreMouse',
  'pet:drag',
  'pet:intent'
] as const satisfies readonly IpcChannel[]

export interface TodoChangedPayload {
  reason: 'create' | 'update' | 'delete' | 'status'
  todoId?: string
}

export interface SummaryChangedPayload {
  weekStart: string
}

export const APP_EVENTS = ['todo:changed', 'summary:changed', 'pet:state-changed'] as const
export type AppEvent = (typeof APP_EVENTS)[number]

export interface DesktopApi {
  invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<Envelope<IpcOutput<C>>>
  on(event: AppEvent, listener: (payload: unknown) => void): () => void
  off(event: AppEvent): void
}
