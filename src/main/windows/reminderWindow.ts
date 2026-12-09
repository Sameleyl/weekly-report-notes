import { BrowserWindow } from 'electron'
import path from 'node:path'
import type { BroadcastFn } from '../services/broadcast'

let reminderWindow: BrowserWindow | null = null

function preloadPath(): string {
  return path.join(__dirname, '../preload/index.js')
}

/** 打开/聚焦提醒小窗；通知点击或托盘入口共用。 */
export function openReminderWindow(date: string, broadcast: BroadcastFn): void {
  if (reminderWindow && !reminderWindow.isDestroyed()) {
    reminderWindow.show()
    reminderWindow.focus()
    broadcast('reminder:open', { date })
    return
  }

  const win = new BrowserWindow({
    width: 400,
    height: 560,
    minWidth: 360,
    minHeight: 420,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    title: '待办提醒',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => {
    win.show()
    win.focus()
    broadcast('reminder:open', { date })
  })
  win.on('closed', () => {
    reminderWindow = null
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void win.loadURL(`${devUrl}#/reminder`)
  else void win.loadFile(path.join(__dirname, '../renderer/index.html'), { hash: '/reminder' })

  reminderWindow = win
}
