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

export interface AgentWorkLogDTO {
  id: string
  date: string
  source: string
  project: string
  content: string
  createdAt: number
}
export interface AgentDailyDraftDTO {
  date: string
  content: string
  revision: string
  updatedAt: number
}
export interface AgentDailyContextDTO {
  date: string
  logs: AgentWorkLogDTO[]
  completedTodos: Array<{ id: string; content: string; completedAt: number | null }>
  revision: string
  draft: AgentDailyDraftDTO | null
  draftStale: boolean
}
export interface LocalMcpStatusDTO {
  enabled: boolean
  listening: boolean
  url: string
  error: string | null
}
export interface DailyReportDTO {
  date: string
  content: string
  createdAt: number
  updatedAt: number
}

export interface DailyReportGetInput {
  date: string
}

export interface DailyReportSaveInput {
  date: string
  content: string
}

export interface DailyReportRangeInput {
  startDate: string
  endDate: string
}

export interface WeeklySummaryDayDTO {
  date: string
  /** 自动日报由已完成待办和 Agent 工作记录派生，不保存为手写日报。 */
  source: 'manual' | 'auto' | null
  content: string | null
  updatedAt: number | null
}

export interface WeeklySummaryDTO {
  weekStart: string
  weekEnd: string
  /** 周一至周五，每天一条日报内容（无日报为 null）。 */
  days: WeeklySummaryDayDTO[]
  reportCount: number
  updatedAt: number
}

export interface SummaryMetaDTO {
  weekStart: string
  weekEnd: string
  reportCount: number
  updatedAt: number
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

/** 宠物业务语义状态。 */
export type PetSemanticState = 'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'

/** 宠物包状态 key。 */
export type PetPackStateKey = 'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'

/** 气泡类型。 */
export type BubbleType = 'reminder' | 'todo-added' | 'todo-completed' | 'overdue'

/** 气泡展示模式：常驻 / 偶发。 */
export type PetBubbleMode = 'always' | 'occasional'

/** 宠物意图类型。 */
export type PetIntentType =
  | 'left-click'
  | 'toggle-todo'
  | 'menu-add-pet'
  | 'menu-hide-pet'
  | 'menu-remove-pet'
  | 'menu-dock-left'
  | 'menu-dock-right'
  | 'menu-dock-bottom'
  | 'menu-undock'
  | 'menu-quit'
  | 'menu-placeholder'
  | 'dismiss-checklist'

/** 宠物贴靠的屏幕边缘。 */
export type PetDockEdge = 'left' | 'right' | 'bottom'

/** 宠物实例持久化状态。 */
export interface PetInstanceState {
  id: string
  packId: string
  position: { x: number; y: number }
  size: number
  displayId: number | null
  visible: boolean
  suspended?: boolean
  /** 贴靠的屏幕边缘；缺省/null 表示未贴边。 */
  dock?: PetDockEdge | null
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
  canRemovePet: boolean
  dock: PetDockEdge | null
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

/** 宠物包动作分组（右键「动作」菜单可点播的动画，不改变业务语义态）。 */
export interface PetPackActionGroup {
  group: string
  animations: PetPackAnimation[]
  /** 可选：是否参与空闲/无待办时的随机动作抽取。 */
  random?: boolean
}

/** 贴边探头：头部圆形范围（窗口坐标，按 manifest.size）与扒边的手（手指朝上、竖向构图的图片）。 */
export interface PetPackPeek {
  head: { x: number; y: number; radius: number }
  hand: string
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
  /** 可选：贴边时扒着边缘探头的素材；缺省时贴边只把身体藏进去一部分。 */
  peek?: PetPackPeek
  states: Record<PetPackStateKey, { animations: PetPackAnimation[] }>
  /** 可选：右键「动作」分组点播动画。 */
  actionGroups?: PetPackActionGroup[]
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
  'summary:get': { input: SummaryWeekInput; output: WeeklySummaryDTO }
  'summary:list': { input: undefined; output: SummaryMetaDTO[] }
  'summary:copy': { input: { weekStart: string; date?: string }; output: { text: string; copied: true } }
  'dailyReport:get': { input: DailyReportGetInput; output: DailyReportDTO | null }
  'dailyReport:save': { input: DailyReportSaveInput; output: DailyReportDTO | null }
  'dailyReport:list': { input: DailyReportRangeInput; output: DailyReportDTO[] }
  'agentWork:context': { input: { date: string }; output: AgentDailyContextDTO }
  'agentWork:remove': { input: { date: string; id: string }; output: { removed: boolean } }
  'mcp:getStatus': { input: undefined; output: LocalMcpStatusDTO }
  'mcp:setEnabled': { input: { enabled: boolean }; output: LocalMcpStatusDTO }
  'mcp:rotateToken': { input: undefined; output: LocalMcpStatusDTO }
  'mcp:copyConfig': { input: { client: 'claude' | 'trae' }; output: { copied: true } }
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
  'pet:getSnapshot': { input: { instanceId: string }; output: PetInstanceViewDTO }
  'pet:setIgnoreMouse': { input: { instanceId: string; ignore: boolean }; output: { applied: boolean } }
  'pet:drag': {
    input: { instanceId: string; phase: 'start' | 'move' | 'end'; screenX: number; screenY: number }
    output: { x: number; y: number; offsetX: number; offsetY: number }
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
  'summary:list',
  'summary:copy',
  'dailyReport:get',
  'dailyReport:save',
  'dailyReport:list',
  'agentWork:context',
  'agentWork:remove',
  'mcp:getStatus',
  'mcp:setEnabled',
  'mcp:rotateToken',
  'mcp:copyConfig',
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

export const APP_EVENTS = [
  'todo:changed',
  'summary:changed',
  'dailyReport:changed',
  'pet:state-changed'
] as const
export type AppEvent = (typeof APP_EVENTS)[number]

export interface DesktopApi {
  invoke<C extends IpcChannel>(channel: C, payload: IpcInput<C>): Promise<Envelope<IpcOutput<C>>>
  on(event: AppEvent, listener: (payload: unknown) => void): () => void
  off(event: AppEvent): void
}
