import { AppError, ERROR_CODES } from '../../shared/errors'
import { isValidDateString } from '../../shared/dateWeek'
import type {
  HolidayImportInput,
  HolidayListInput,
  PetBubbleMode,
  PetIntentType,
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

const MAX_CONTENT_LENGTH = 500
const MAX_NOTE_LENGTH = 2000
const MAX_JSON_LENGTH = 1024 * 1024

function asObject(payload: unknown): Record<string, unknown> {
  if (payload === undefined || payload === null) return {}
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, '入参必须为对象')
  }
  return payload as Record<string, unknown>
}

function requireString(obj: Record<string, unknown>, key: string, maxLength: number): string {
  const value = obj[key]
  if (typeof value !== 'string') throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为字符串`)
  if (value.length > maxLength) throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 超过最大长度 ${maxLength}`)
  return value
}

function optionalString(obj: Record<string, unknown>, key: string): string | undefined {
  const value = obj[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为字符串`)
  return value
}

function requireBoolean(obj: Record<string, unknown>, key: string): boolean {
  const value = obj[key]
  if (typeof value !== 'boolean') throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为布尔值`)
  return value
}

function optionalDate(obj: Record<string, unknown>, key: string): string | undefined {
  const value = optionalString(obj, key)
  if (value !== undefined && !isValidDateString(value)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为合法日期 YYYY-MM-DD`)
  }
  return value
}

export function validateTodoList(payload: unknown): TodoListInput {
  const obj = asObject(payload)
  const filter = obj.filter
  if (filter !== 'day' && filter !== 'open' && filter !== 'all') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'filter 必须为 day/open/all')
  }
  const status = obj.status
  if (status !== undefined && status !== 'open' && status !== 'done') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'status 必须为 open/done')
  }
  const date = optionalDate(obj, 'date')
  if (filter === 'day' && !date) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'filter=day 时必须提供 date')
  }
  return { filter, date, status: status as TodoListInput['status'] }
}

export function validateTodoCreate(payload: unknown): TodoCreateInput {
  const obj = asObject(payload)
  const content = requireString(obj, 'content', MAX_CONTENT_LENGTH)
  return { content, todoDate: optionalDate(obj, 'todoDate') }
}

export function validateTodoUpdate(payload: unknown): TodoUpdateInput {
  const obj = asObject(payload)
  return {
    id: requireString(obj, 'id', 100),
    content: requireString(obj, 'content', MAX_CONTENT_LENGTH)
  }
}

export function validateTodoDelete(payload: unknown): TodoDeleteInput {
  return { id: requireString(asObject(payload), 'id', 100) }
}

export function validateTodoSetStatus(payload: unknown): TodoSetStatusInput {
  const obj = asObject(payload)
  return { id: requireString(obj, 'id', 100), completed: requireBoolean(obj, 'completed') }
}

export function validateSummaryWeek(payload: unknown): SummaryWeekInput {
  return { weekStart: optionalDate(asObject(payload), 'weekStart') }
}

export function validateSummaryUpdateNote(payload: unknown): SummaryNoteInput {
  const obj = asObject(payload)
  const weekStart = optionalString(obj, 'weekStart')
  if (!weekStart || !isValidDateString(weekStart)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为合法日期')
  }
  return { weekStart, note: requireString(obj, 'note', MAX_NOTE_LENGTH) }
}

export function validateSummaryCopy(payload: unknown): { weekStart: string } {
  const obj = asObject(payload)
  const weekStart = optionalString(obj, 'weekStart')
  if (!weekStart || !isValidDateString(weekStart)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'weekStart 必须为合法日期')
  }
  return { weekStart }
}

export function validateNoInput(_payload: unknown): undefined {
  return undefined
}

export function validateSetEnabled(payload: unknown): { enabled: boolean } {
  return { enabled: requireBoolean(asObject(payload), 'enabled') }
}

export function validateWidgetShortcut(payload: unknown): { accelerator: string } {
  const obj = asObject(payload)
  const accelerator = requireString(obj, 'accelerator', 64)
  return { accelerator: accelerator.trim() }
}

export function validateHolidayList(payload: unknown): HolidayListInput {
  const obj = asObject(payload)
  const year = obj.year
  if (!Number.isInteger(year) || (year as number) < 2000 || (year as number) > 2100) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'year 必须为 2000–2100 的整数')
  }
  return { year: year as number }
}

export function validateHolidayImport(payload: unknown): HolidayImportInput {
  const obj = asObject(payload)
  const jsonText = requireString(obj, 'jsonText', MAX_JSON_LENGTH)
  return { jsonText }
}

export function validateWidgetState(payload: unknown): WidgetStatePatch {
  const obj = asObject(payload)
  const patch: WidgetStatePatch = {}
  const numericKeys = ['x', 'y', 'width', 'opacity'] as const
  for (const key of numericKeys) {
    const value = obj[key]
    if (value === undefined || value === null) continue
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为有限数字`)
    }
    patch[key] = value
  }
  const visible = obj.visible
  if (visible !== undefined && visible !== null) {
    if (typeof visible !== 'boolean') {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'visible 必须为布尔值')
    }
    patch.visible = visible
  }
  const pinned = obj.pinned
  if (pinned !== undefined && pinned !== null) {
    if (typeof pinned !== 'boolean') {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'pinned 必须为布尔值')
    }
    patch.pinned = pinned
  }
  return patch
}

const PET_INTENT_TYPES: readonly PetIntentType[] = [
  'left-click',
  'toggle-todo',
  'menu-add-pet',
  'menu-hide-pet',
  'menu-quit',
  'menu-placeholder',
  'dismiss-checklist'
]

const PET_DRAG_PHASES = ['start', 'move', 'end'] as const

function requireFiniteNumber(obj: Record<string, unknown>, key: string): number {
  const value = obj[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, `${key} 必须为有限数字`)
  }
  return value
}

export function validatePetSnapshot(payload: unknown): { instanceId: string } {
  const obj = asObject(payload)
  return { instanceId: requireString(obj, 'instanceId', 100) }
}

export function validatePetSetIgnoreMouse(payload: unknown): { instanceId: string; ignore: boolean } {
  const obj = asObject(payload)
  return {
    instanceId: requireString(obj, 'instanceId', 100),
    ignore: requireBoolean(obj, 'ignore')
  }
}

export function validatePetDrag(payload: unknown): {
  instanceId: string
  phase: 'start' | 'move' | 'end'
  screenX: number
  screenY: number
} {
  const obj = asObject(payload)
  const phase = obj.phase
  if (typeof phase !== 'string' || !PET_DRAG_PHASES.includes(phase as (typeof PET_DRAG_PHASES)[number])) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'phase 必须为 start/move/end')
  }
  return {
    instanceId: requireString(obj, 'instanceId', 100),
    phase: phase as 'start' | 'move' | 'end',
    screenX: requireFiniteNumber(obj, 'screenX'),
    screenY: requireFiniteNumber(obj, 'screenY')
  }
}

export function validatePetIntent(payload: unknown): { instanceId: string; type: PetIntentType; todoId?: string } {
  const obj = asObject(payload)
  const type = obj.type
  if (typeof type !== 'string' || !PET_INTENT_TYPES.includes(type as PetIntentType)) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'type 必须为合法意图类型')
  }
  const instanceId = requireString(obj, 'instanceId', 100)
  const todoId = optionalString(obj, 'todoId')
  if (type === 'toggle-todo' && !todoId) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'toggle-todo 必须提供 todoId')
  }
  return { instanceId, type: type as PetIntentType, ...(todoId !== undefined ? { todoId } : {}) }
}

export function validatePetPack(payload: unknown): { packId: string } {
  const packId = requireString(asObject(payload), 'packId', 100).trim()
  if (!packId) throw new AppError(ERROR_CODES.VALIDATION_001, 'packId 不能为空')
  return { packId }
}

export function validatePetBubbleMode(payload: unknown): { mode: PetBubbleMode } {
  const mode = asObject(payload).mode
  if (mode !== 'always' && mode !== 'occasional') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'mode 必须为 always/occasional')
  }
  return { mode }
}

/** 规则保存入参形状校验（业务规则由共享 validateReminderRuleInput 在服务层校验）。 */
export function validateSaveReminderRule(payload: unknown): ReminderRuleInput {
  const obj = asObject(payload)
  const id = optionalString(obj, 'id')
  if (id !== undefined && id.length > 100) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'id 超过最大长度 100')
  }

  const weekdays = obj.weekdays
  if (!Array.isArray(weekdays) || weekdays.some((day) => typeof day !== 'number')) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'weekdays 必须为数字数组')
  }

  const startTime = obj.startTime
  if (typeof startTime !== 'string') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'startTime 必须为字符串')
  }
  const endTime = obj.endTime
  if (typeof endTime !== 'string') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'endTime 必须为字符串')
  }

  const fireTimes = obj.fireTimes
  if (!Array.isArray(fireTimes) || fireTimes.some((time) => typeof time !== 'string')) {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'fireTimes 必须为字符串数组')
  }

  const enabled = requireBoolean(obj, 'enabled')

  return {
    ...(id !== undefined ? { id } : {}),
    weekdays: weekdays as number[],
    startTime,
    endTime,
    fireTimes: fireTimes as string[],
    enabled
  }
}

export function validateDeleteReminderRule(payload: unknown): { id: string } {
  return { id: requireString(asObject(payload), 'id', 100) }
}
