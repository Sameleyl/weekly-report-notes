export const ERROR_CODES = {
  VALIDATION_001: 'ERR_VALIDATION_001',
  VALIDATION_002: 'ERR_VALIDATION_002',
  NOT_FOUND_001: 'ERR_NOT_FOUND_001',
  NOT_FOUND_002: 'ERR_NOT_FOUND_002',
  DB_001: 'ERR_DB_001',
  DB_002: 'ERR_DB_002',
  IO_001: 'ERR_IO_001',
  PARSE_001: 'ERR_PARSE_001',
  INTERNAL_001: 'ERR_INTERNAL_001'
} as const

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES]

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  ERR_VALIDATION_001: '字段格式或范围不合法',
  ERR_VALIDATION_002: '待办内容不能为空',
  ERR_NOT_FOUND_001: '该待办已不存在',
  ERR_NOT_FOUND_002: '该周汇总尚未生成',
  ERR_DB_001: '保存失败，请重试',
  ERR_DB_002: '数据库忙，请稍后重试',
  ERR_IO_001: '系统操作失败，请重试',
  ERR_PARSE_001: '文件解析失败，请检查格式',
  ERR_INTERNAL_001: '操作失败'
}

export interface ErrorPayload {
  code: ErrorCode
  message: string
  details?: unknown
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly details?: unknown

  constructor(code: ErrorCode, message?: string, details?: unknown) {
    super(message || ERROR_MESSAGES[code])
    this.name = 'AppError'
    this.code = code
    this.details = details
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError || (!!error && typeof error === 'object' && 'code' in error && 'message' in error)
}
