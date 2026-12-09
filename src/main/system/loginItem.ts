import { app } from 'electron'
import { AppError, ERROR_CODES } from '../../shared/errors'
import { logger } from '../utils/logger'

const AUTOSTART_ARG = '--autostart'

export interface AutoLaunchResult {
  enabled: boolean
  effective: boolean
}

export function getAutoLaunch(): boolean {
  try {
    return app.getLoginItemSettings().openAtLogin
  } catch {
    return false
  }
}

export function setAutoLaunch(enabled: boolean): AutoLaunchResult {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled, path: process.execPath, args: [AUTOSTART_ARG] })
  } catch (error) {
    logger.error('setLoginItemSettings failed', {
      message: error instanceof Error ? error.message : String(error)
    })
    throw new AppError(ERROR_CODES.IO_001, '开机自启设置失败')
  }
  const effective = app.getLoginItemSettings().openAtLogin
  if (effective !== enabled) {
    throw new AppError(ERROR_CODES.IO_001, '开机自启未生效，请稍后重试')
  }
  return { enabled, effective }
}

/** 首次运行默认开启自启（开发态 electron.exe 不写系统注册表）。 */
export function ensureDefaultAutoLaunch(settings: { get: (key: string) => string | null; set: (key: string, value: string) => void }): void {
  if (settings.get('autolaunch_initialized') === '1') return
  const isDevRuntime = Boolean(process.env['ELECTRON_RENDERER_URL'])
  if (!isDevRuntime) {
    try {
      app.setLoginItemSettings({ openAtLogin: true, path: process.execPath, args: [AUTOSTART_ARG] })
    } catch (error) {
      logger.warn('default auto launch failed', {
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }
  settings.set('autolaunch_initialized', '1')
}
