import { BrowserWindow } from 'electron'
import type { BroadcastFn } from '../services/broadcast'

/** 广播到所有窗口；窗口已销毁时跳过。 */
export function createEventBus(): BroadcastFn {
  return (event, payload) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.isDestroyed()) continue
      const contents = win.webContents
      if (!contents || contents.isDestroyed()) continue
      try {
        contents.send(event, payload)
      } catch {
        // 单个窗口失败不影响其他窗口
      }
    }
  }
}
