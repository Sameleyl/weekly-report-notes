import { BrowserWindow, ipcMain } from 'electron'
import { fail, ok } from '../error'

/** 自定义标题栏的窗口控制（仅作用于发起调用所在窗口）。 */
export function registerWindowChannels(): void {
  ipcMain.handle('window:minimize', (event) => {
    try {
      BrowserWindow.fromWebContents(event.sender)?.minimize()
      return ok({ minimized: true as const })
    } catch (error) {
      return fail(error)
    }
  })

  ipcMain.handle('window:toggleMaximize', (event) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      if (win) {
        if (win.isMaximized()) win.unmaximize()
        else win.maximize()
      }
      return ok({ maximized: win ? win.isMaximized() : false })
    } catch (error) {
      return fail(error)
    }
  })

  ipcMain.handle('window:close', (event) => {
    try {
      BrowserWindow.fromWebContents(event.sender)?.close()
      return ok({ closed: true as const })
    } catch (error) {
      return fail(error)
    }
  })
}
