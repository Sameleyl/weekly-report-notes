import { logger } from '../utils/logger'
import {
  ERROR_CODES,
  ERROR_MESSAGES,
  isAppError,
  type ErrorCode,
  type ErrorPayload
} from '../../shared/errors'
import type { Envelope } from '../../shared/types'

export function ok<T>(data: T): Envelope<T> {
  return { ok: true, data }
}

function toPayload(error: unknown): ErrorPayload {
  if (isAppError(error)) {
    return { code: error.code, message: error.message, details: (error as { details?: unknown }).details }
  }
  const sqliteCode = (error as { code?: unknown })?.code
  if (typeof sqliteCode === 'string' && sqliteCode === 'SQLITE_BUSY') {
    return { code: ERROR_CODES.DB_002, message: ERROR_MESSAGES.ERR_DB_002 }
  }
  if (typeof sqliteCode === 'string' && sqliteCode.startsWith('SQLITE_')) {
    return { code: ERROR_CODES.DB_001, message: ERROR_MESSAGES.ERR_DB_001 }
  }
  return { code: ERROR_CODES.INTERNAL_001, message: ERROR_MESSAGES.ERR_INTERNAL_001 }
}

/** 统一错误信封；堆栈只进日志，不进响应。 */
export function fail(error: unknown): Envelope<never> {
  const payload = toPayload(error)
  const loggable: ErrorCode[] = [ERROR_CODES.INTERNAL_001, ERROR_CODES.DB_001, ERROR_CODES.DB_002, ERROR_CODES.IO_001]
  if (loggable.includes(payload.code)) {
    logger.error('ipc handler failed', {
      code: payload.code,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined
    })
  }
  return { ok: false, error: payload }
}
