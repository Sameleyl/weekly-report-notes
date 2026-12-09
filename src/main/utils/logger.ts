import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

const RETENTION_DAYS = 7
let logDir: string | null = null

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function dayStamp(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
}

function logFile(): string {
  return path.join(logDir as string, `main-${dayStamp(new Date())}.log`)
}

function cleanup(): void {
  if (!logDir) return
  const cutoff = Date.now() - RETENTION_DAYS * 86_400_000
  for (const name of fs.readdirSync(logDir)) {
    if (!/^main-\d{8}\.log$/.test(name)) continue
    const full = path.join(logDir, name)
    try {
      if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full)
    } catch {
      // 清理失败不影响主流程
    }
  }
}

/** 初始化按天滚动的日志目录（userData/logs），仅主进程使用。 */
export function initLogger(): void {
  logDir = path.join(app.getPath('userData'), 'logs')
  fs.mkdirSync(logDir, { recursive: true })
  cleanup()
}

function write(level: 'INFO' | 'WARN' | 'ERROR', message: string, meta?: unknown): void {
  if (!logDir) return
  const extra = meta === undefined ? '' : ` ${safeJson(meta)}`
  const line = `${new Date().toISOString()} [${level}] ${message}${extra}\n`
  try {
    fs.appendFileSync(logFile(), line, 'utf8')
  } catch {
    // 日志写入失败不阻断业务
  }
}

function safeJson(meta: unknown): string {
  try {
    return JSON.stringify(meta)
  } catch {
    return '[unserializable]'
  }
}

/** 注意：调用方不得把待办正文写入日志。 */
export const logger = {
  info: (message: string, meta?: unknown) => write('INFO', message, meta),
  warn: (message: string, meta?: unknown) => write('WARN', message, meta),
  error: (message: string, meta?: unknown) => write('ERROR', message, meta),
  logDir: () => logDir
}
