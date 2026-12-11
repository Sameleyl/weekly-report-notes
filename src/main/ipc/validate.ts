import { AppError, ERROR_CODES } from '../../shared/errors'
import { isValidDateString } from '../../shared/dateWeek'
import type {
  HolidayImportInput,
  HolidayListInput,
  SummaryNoteInput,
  SummaryWeekInput,
  TodoCreateInput,
  TodoDeleteInput,
  TodoListInput,
  TodoSetStatusInput,
  TodoUpdateInput,
  WidgetForm,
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

export function validateSetForm(payload: unknown): { form: WidgetForm } {
  const form = asObject(payload).form
  if (form !== 'pet' && form !== 'card') {
    throw new AppError(ERROR_CODES.VALIDATION_001, 'form 必须为 pet/card')
  }
  return { form }
}
