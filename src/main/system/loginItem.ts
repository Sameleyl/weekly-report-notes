import { app, type LoginItemSettingsOptions } from 'electron'
import { AppError, ERROR_CODES } from '../../shared/errors'
import { logger } from '../utils/logger'

const AUTOSTART_ARG = '--autostart'

export interface AutoLaunchResult {
  enabled: boolean
  effective: boolean
}

/** Windows 下 set/get 必须使用同一组 path/args，否则会读到默认项导致“设置成功但回显失败”。 */
function loginItemOptions(): LoginItemSettingsOptions {
  return { path: process.execPath, args: [AUTOSTART_ARG] }
}

function readOpenAtLogin(): boolean {
  return app.getLoginItemSettings(loginItemOptions()).openAtLogin
}

export function getAutoLaunch(): boolean {
  try {
    if (readOpenAtLogin()) return true
    // 兼容旧版本写入的无参启动项
    return app.getLoginItemSettings().openAtLogin
  } catch {
    return false
  }
}

export function setAutoLaunch(enabled: boolean): AutoLaunchResult {
  try {
    app.setLoginItemSettings({ openAtLogin: enabled, ...loginItemOptions() })
  } catch (error) {
    logger.error('setLoginItemSettings failed', {
      message: error instanceof Error ? error.message : String(error)
    })
    throw new AppError(ERROR_CODES.IO_001, '开机自启设置失败')
  }

  let effective = readOpenAtLogin()
  if (effective !== enabled) {
    // 个别 Windows 版本对带 args 的注册项读取滞后，退回无参读取再判定
    effective = app.getLoginItemSettings().openAtLogin
  }
  if (effective !== enabled) {
    logger.warn('auto launch not effective', { enabled, effective })
    throw new AppError(ERROR_CODES.IO_001, '开机自启未生效，请稍后重试')
  }
  return { enabled, effective }
}

/** 首次运行默认开启自启（开发态 electron.exe 不写系统注册表）。 */
export function ensureDefaultAutoLaunch(settings: {
  get: (key: string) => string | null
  set: (key: string, value: string) => void
}): void {
  if (settings.get('autolaunch_initialized') === '1') return
  const isDevRuntime = Boolean(process.env['ELECTRON_RENDERER_URL'])
  if (!isDevRuntime) {
    try {
      app.setLoginItemSettings({ openAtLogin: true, ...loginItemOptions() })
    } catch (error) {
      logger.warn('default auto launch failed', {
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }
  settings.set('autolaunch_initialized', '1')
}
