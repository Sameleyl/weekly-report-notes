import { BrowserWindow } from 'electron'
import path from 'node:path'

function preloadPath(): string {
  return path.join(__dirname, '../preload/index.js')
}

function loadRenderer(win: BrowserWindow, file: string): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void win.loadURL(`${devUrl.replace(/\/$/, '')}/${file}`)
  else void win.loadFile(path.join(__dirname, '../renderer', file))
}

/**
 * 提醒小窗：独立无边框小窗，展示今日新增与历史未完成，可就地勾选。
 * 关闭仅关闭窗口，不改变提醒开关、不补发。
 */
export class ReminderWindowController {
  private win: BrowserWindow | null = null

  open(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.show()
      this.win.focus()
      return
    }
    const win = new BrowserWindow({
      width: 400,
      height: 580,
      minWidth: 360,
      minHeight: 420,
      frame: false,
      resizable: true,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      backgroundColor: '#F2F2F7',
      title: '待办提醒',
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    win.setMenu(null)
    win.once('ready-to-show', () => win.show())
    win.on('closed', () => {
      this.win = null
    })
    loadRenderer(win, 'reminder.html')
    this.win = win
  }
}
