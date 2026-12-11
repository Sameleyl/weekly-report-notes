import { app, clipboard, dialog, globalShortcut, Menu, type Tray } from 'electron'
import path from 'node:path'
import { currentWeekStart } from '../shared/dateWeek'
import { openDatabase, type DB } from './db'
import { importBuiltinHolidays } from './db/importHolidays'
import { migrate } from './db/migrate'
import { seed } from './db/seed'
import { registerIpc } from './ipc/register'
import { HolidayRepository } from './repositories/holidayRepository'
import { SettingRepository } from './repositories/settingRepository'
import { SummaryRepository } from './repositories/summaryRepository'
import { TodoRepository } from './repositories/todoRepository'
import { HolidayService } from './services/holidayService'
import { ReminderPayloadService } from './services/reminderPayloadService'
import { SchedulerService } from './services/schedulerService'
import { SummaryCopyService } from './services/summaryCopyService'
import { SummaryService } from './services/summaryService'
import { TodoService } from './services/todoService'
import { createEventBus } from './system/eventBus'
import { ensureDefaultAutoLaunch, getAutoLaunch, setAutoLaunch } from './system/loginItem'
import { createNotifier } from './system/notifier'
import { createTray } from './system/tray'
import { initLogger, logger } from './utils/logger'
import { holidayJsonPath } from './utils/resources'
import { setQuitting } from './windows/lifecycle'
import { createMainWindow, getMainWindow, showMainWindow } from './windows/mainWindow'
import { ReminderWindowController } from './windows/reminderWindow'
import { WidgetWindowController } from './windows/widgetWindow'

let db: DB | null = null
let scheduler: SchedulerService | null = null
let tray: Tray | null = null

const DEFAULT_WIDGET_SHORTCUT = 'CommandOrControl+Alt+W'

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  bootstrap()
}

function bootstrap(): void {
  app.setAppUserModelId('com.weeklyreport.notes')
  Menu.setApplicationMenu(null)

  app.on('second-instance', () => {
    showMainWindow()
  })
  app.on('before-quit', () => {
    setQuitting(true)
  })
  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    scheduler?.stop()
    try {
      db?.close()
    } catch {
      // 关闭失败不阻断退出
    }
  })
  // 托盘常驻：所有窗口关闭也不退出进程
  app.on('window-all-closed', () => undefined)
  app.on('activate', () => {
    showMainWindow()
  })

  app
    .whenReady()
    .then(init)
    .catch((error: unknown) => {
      logger.error('bootstrap failed', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      })
      dialog.showErrorBox('周报便签启动失败', error instanceof Error ? error.message : String(error))
      app.exit(1)
    })
}

function quitNow(): void {
  setQuitting(true)
  app.quit()
}

/** 托盘退出：二次确认；文案明确“仅本次退出，开机仍自启”。 */
function confirmAndQuit(): void {
  const options = {
    type: 'question' as const,
    buttons: ['退出', '取消'],
    defaultId: 1,
    cancelId: 1,
    title: '退出周报便签',
    message: '确定退出应用？',
    detail: '退出后本次会话不再提醒；开机自启设置不会被关闭，重启电脑后仍会自启。'
  }
  const win = getMainWindow()
  const choice = win ? dialog.showMessageBoxSync(win, options) : dialog.showMessageBoxSync(options)
  if (choice === 0) quitNow()
}

function init(): void {
  initLogger()

  const dbPath = path.join(app.getPath('userData'), 'data', 'weekly.db')
  const opened = openDatabase(dbPath)
  db = opened.db
  migrate(db)
  seed(db)

  const holidayImport = importBuiltinHolidays(db, holidayJsonPath())
  if (holidayImport.status === 'imported') {
    logger.info('builtin holidays imported', { imported: holidayImport.imported, version: holidayImport.version })
  } else if (holidayImport.status === 'invalid' || holidayImport.status === 'missing') {
    logger.warn('builtin holidays not imported', holidayImport)
  }

  const todoRepo = new TodoRepository(db)
  const summaryRepo = new SummaryRepository(db)
  const settingRepo = new SettingRepository(db)
  const holidayRepo = new HolidayRepository(db)
  const eventBus = createEventBus()

  const holidays = new HolidayService(holidayRepo, settingRepo)
  const todoService = new TodoService(todoRepo, summaryRepo, eventBus)
  const payloadService = new ReminderPayloadService(todoRepo, holidays)
  const summaryService = new SummaryService(summaryRepo, todoRepo, eventBus)
  const summaryCopy = new SummaryCopyService(summaryService, (text) => clipboard.writeText(text))

  ensureDefaultAutoLaunch(settingRepo)

  const reminderWindow = new ReminderWindowController()
  const widgetWindow = new WidgetWindowController(settingRepo, eventBus)

  // 桌面组件全局快捷键（可配置）：按下即在浮标/卡片形态间切换；隐藏态先按当前形态显示
  let currentWidgetShortcut: string | null = null
  const applyWidgetShortcut = (accelerator: string): boolean => {
    if (currentWidgetShortcut) {
      try {
        globalShortcut.unregister(currentWidgetShortcut)
      } catch {
        // 忽略注销失败
      }
      currentWidgetShortcut = null
    }
    if (!accelerator) return true
    try {
      const ok = globalShortcut.register(accelerator, () => widgetWindow.toggleForm())
      if (ok) currentWidgetShortcut = accelerator
      return ok
    } catch {
      return false
    }
  }
  const storedWidgetShortcut = settingRepo.get('widget_shortcut') ?? DEFAULT_WIDGET_SHORTCUT
  if (!applyWidgetShortcut(storedWidgetShortcut)) {
    logger.warn('register widget shortcut failed', { accelerator: storedWidgetShortcut })
  }

  registerIpc({
    todos: todoService,
    summaries: summaryService,
    summaryCopy,
    holidays,
    reminder: {
      payloads: payloadService,
      open: () => reminderWindow.open()
    },
    widget: widgetWindow,
    getSettings: () => ({
      autoLaunch: getAutoLaunch(),
      remindersEnabled: (settingRepo.get('reminders_enabled') ?? '1') === '1',
      appVersion: app.getVersion(),
      dbPath,
      holidayYears: holidays.getCoveredYears(),
      widgetShortcut: settingRepo.get('widget_shortcut') ?? DEFAULT_WIDGET_SHORTCUT
    }),
    setAutoLaunch: (enabled) => setAutoLaunch(enabled),
    setRemindersEnabled: (enabled) => {
      settingRepo.set('reminders_enabled', enabled ? '1' : '0')
      return { enabled }
    },
    setWidgetShortcut: (accelerator: string) => {
      const registered = applyWidgetShortcut(accelerator)
      if (registered) settingRepo.set('widget_shortcut', accelerator)
      return { accelerator, registered }
    },
    // 设置页已在渲染层二次确认，这里直接退出
    quit: quitNow
  })

  const mainWin = createMainWindow()
  mainWin.once('ready-to-show', () => {
    if (!process.argv.includes('--autostart')) mainWin.show()
  })

  const notifier = createNotifier(showMainWindow)

  const trayHandle = createTray({
    showMain: showMainWindow,
    generateSummary: () => {
      try {
        summaryService.generate(currentWeekStart(), 'manual')
      } catch (error) {
        logger.error('tray generate summary failed', {
          message: error instanceof Error ? error.message : String(error)
        })
      }
    },
    openReminder: () => reminderWindow.open(),
    getWidgetVisible: () => widgetWindow.getState().visible,
    toggleWidget: (visible: boolean) => {
      if (visible) widgetWindow.show(true)
      else widgetWindow.hide()
    },
    getAutoLaunch,
    toggleAutoLaunch: (enabled) => {
      setAutoLaunch(enabled)
    },
    quit: confirmAndQuit
  })

  tray = trayHandle?.tray ?? null
  // 组件显隐变化时同步托盘菜单勾选态
  widgetWindow.onVisibilityChange = (visible) => trayHandle?.refreshWidgetVisibility(visible)

  scheduler = new SchedulerService({
    settings: settingRepo,
    holidays,
    payloads: payloadService,
    summaries: summaryService,
    notify: (payload) => {
      notifier.show(payload)
      reminderWindow.open()
    },
    onError: (error, phase) => {
      logger.error(`scheduler error: ${phase}`, {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      })
    }
  })
  scheduler.start()

  // 恢复桌面组件的上次可见状态（不抢占焦点）
  widgetWindow.restoreOnStartup()

  if (opened.recovered) {
    void dialog.showMessageBox({
      type: 'warning',
      title: '数据文件异常',
      message: '数据文件异常，已重建空库',
      detail: opened.corruptBackupPath ? `原文件已保留：${opened.corruptBackupPath}` : undefined
    })
  }
}
