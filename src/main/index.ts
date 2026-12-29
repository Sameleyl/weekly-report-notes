import { app, clipboard, dialog, globalShortcut, Menu, type Tray } from 'electron'
import path from 'node:path'
import { currentWeekStart } from '../shared/dateWeek'
import { AppError, ERROR_CODES } from '../shared/errors'
import type { TodoChangedPayload } from '../shared/types'
import { openDatabase, type DB } from './db'
import { importBuiltinHolidays } from './db/importHolidays'
import { migrate } from './db/migrate'
import { seed } from './db/seed'
import { registerIpc } from './ipc/register'
import { registerAgentWorkChannels } from './ipc/channels/agentWork'
import { LocalMcpServer } from './mcp/localMcp'
import { AgentWorkRepository } from './repositories/agentWorkRepository'
import { AgentWorkService } from './services/agentWorkService'
import { PetPackCatalog } from './pet/PetPackCatalog'
import { PetStateStore } from './pet/PetStateStore'
import { PetWindowManager } from './pet/PetWindowManager'
import { PetDirector } from './pet/director/PetDirector'
import { DailyReportRepository } from './repositories/dailyReportRepository'
import { HolidayRepository } from './repositories/holidayRepository'
import { SettingRepository } from './repositories/settingRepository'
import { SummaryRepository } from './repositories/summaryRepository'
import { TodoRepository } from './repositories/todoRepository'
import type { BroadcastFn } from './services/broadcast'
import { DailyReportService } from './services/dailyReportService'
import { HolidayService } from './services/holidayService'
import { ReminderPayloadService } from './services/reminderPayloadService'
import { ReminderRuleService } from './services/reminderRuleService'
import { SchedulerService } from './services/schedulerService'
import { SummaryCopyService } from './services/summaryCopyService'
import { SummaryService } from './services/summaryService'
import { TodoService } from './services/todoService'
import { createEventBus } from './system/eventBus'
import { ensureDefaultAutoLaunch, getAutoLaunch, setAutoLaunch } from './system/loginItem'
import { createNotifier } from './system/notifier'
import { createTray } from './system/tray'
import { WidgetShortcutManager } from './system/widgetShortcut'
import { initLogger, logger } from './utils/logger'
import { holidayJsonPath } from './utils/resources'
import { setQuitting } from './windows/lifecycle'
import { createMainWindow, getMainWindow, showMainWindow } from './windows/mainWindow'

let db: DB | null = null
let localMcp: LocalMcpServer | null = null
let scheduler: SchedulerService | null = null
let tray: Tray | null = null
let petWindowManager: PetWindowManager | null = null
let petDirector: PetDirector | null = null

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
    localMcp?.stop()
    petDirector?.dispose()
    petWindowManager?.dispose()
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
  const dailyReportRepo = new DailyReportRepository(db)
  const settingRepo = new SettingRepository(db)
  const holidayRepo = new HolidayRepository(db)
  const rawEventBus = createEventBus()

  // 广播包装：业务事件照常广播到窗口，同时把 todo:changed 转给宠物导演。
  let directorRef: PetDirector | null = null
  const broadcast: BroadcastFn = (event, payload) => {
    rawEventBus(event, payload)
    if (event === 'todo:changed' && directorRef) {
      directorRef.onTodoChanged(payload as TodoChangedPayload)
    }
  }

  const holidays = new HolidayService(holidayRepo, settingRepo)
  const todoService = new TodoService(todoRepo, summaryRepo, broadcast)
  const payloadService = new ReminderPayloadService(todoRepo, holidays)
  const dailyReportService = new DailyReportService(dailyReportRepo, broadcast)
  const agentWorkRepo = new AgentWorkRepository(db)
  const agentWork = new AgentWorkService(agentWorkRepo, todoRepo, broadcast)
  localMcp = new LocalMcpServer(settingRepo, agentWork, app.getVersion())
  registerAgentWorkChannels(agentWork, localMcp, (text) => clipboard.writeText(text))
  localMcp.start()
  const summaryService = new SummaryService(dailyReportRepo, todoRepo, broadcast, Date.now, agentWorkRepo)
  const summaryCopy = new SummaryCopyService(summaryService, (text) => clipboard.writeText(text))

  ensureDefaultAutoLaunch(settingRepo)

  const reminderRuleService = new ReminderRuleService(settingRepo)

  // 宠物子系统装配：状态持久化 → 窗口管理 → 导演（端口复用 TodoRepository/TodoService）
  const petStateStore = new PetStateStore(settingRepo)
  const petPackCatalog = new PetPackCatalog()
  const manager = new PetWindowManager({
    store: petStateStore,
    broadcast,
    getManifest: (packId) => petPackCatalog.getManifest(packId)
  })
  const director = new PetDirector({
    signals: {
      listOpen: () => todoRepo.listAll('open'),
      listOpenBefore: (date) => todoRepo.listOpenBefore(date)
    },
    business: {
      setTodoStatus: (id, completed) => todoService.setStatus({ id, completed }),
      listOpen: () => todoRepo.listAll('open')
    },
    manager,
    quit: confirmAndQuit,
    getManifest: (packId) => petPackCatalog.getManifest(packId)
  })
  petWindowManager = manager
  petDirector = director
  directorRef = director

  // 全局快捷键（复用 widget_shortcut 配置）：语义改为显隐桌面宠物
  const shortcutManager = new WidgetShortcutManager({
    settings: settingRepo,
    register: (accelerator, callback) => {
      try {
        return globalShortcut.register(accelerator, callback)
      } catch {
        return false
      }
    },
    unregister: (accelerator) => {
      try {
        globalShortcut.unregister(accelerator)
      } catch {
        // 忽略注销失败
      }
    },
    onTrigger: () => manager.toggleVisibility(),
    log: logger
  })
  shortcutManager.init()

  registerIpc({
    todos: todoService,
    summaries: summaryService,
    summaryCopy,
    dailyReports: dailyReportService,
    holidays,
    reminderRules: reminderRuleService,
    pet: { manager, director },
    getSettings: () => ({
      autoLaunch: getAutoLaunch(),
      remindersEnabled: (settingRepo.get('reminders_enabled') ?? '1') === '1',
      appVersion: app.getVersion(),
      dbPath,
      holidayYears: holidays.getCoveredYears(),
      widgetShortcut: shortcutManager.getConfigured(),
      widgetShortcutRegistered: shortcutManager.isRegistered(),
      petPackId: manager.getActivePackId(),
      petBubbleMode: manager.getBubbleMode(),
      petPacks: petPackCatalog.listPacks()
    }),
    setAutoLaunch: (enabled) => setAutoLaunch(enabled),
    setRemindersEnabled: (enabled) => {
      settingRepo.set('reminders_enabled', enabled ? '1' : '0')
      return { enabled }
    },
    setWidgetShortcut: (accelerator: string) => shortcutManager.apply(accelerator),
    setPetPack: (packId: string) => {
      if (!petPackCatalog.hasPack(packId)) {
        throw new AppError(ERROR_CODES.VALIDATION_001, '未知宠物包')
      }
      manager.setActivePack(packId)
      director.refresh()
      return { packId }
    },
    setPetBubbleMode: (mode) => {
      manager.setBubbleMode(mode)
      director.refresh()
      return { mode }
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
    getPetVisible: () => manager.isAnyVisible(),
    togglePetVisible: (visible: boolean) => {
      if (visible) manager.showAll()
      else manager.hideAll()
    },
    getAutoLaunch,
    toggleAutoLaunch: (enabled) => {
      setAutoLaunch(enabled)
    },
    quit: confirmAndQuit
  })

  tray = trayHandle?.tray ?? null
  // 宠物显隐变化时同步托盘菜单勾选态
  manager.onVisibilityChange = (visible) => trayHandle?.refreshPetVisibility(visible)

  scheduler = new SchedulerService({
    settings: settingRepo,
    holidays,
    payloads: payloadService,
    summaries: summaryService,
    notify: (payload) => {
      notifier.show(payload)
      director.onReminder(payload)
    },
    onError: (error, phase) => {
      logger.error(`scheduler error: ${phase}`, {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      })
    }
  })
  scheduler.start()

  // 启动顺序：宠物状态 load/迁移 → 创建宠物窗口并推送初始状态
  manager.init()
  director.init()
  trayHandle?.refreshPetVisibility(manager.isAnyVisible())

  if (opened.recovered) {
    void dialog.showMessageBox({
      type: 'warning',
      title: '数据文件异常',
      message: '数据文件异常，已重建空库',
      detail: opened.corruptBackupPath ? `原文件已保留：${opened.corruptBackupPath}` : undefined
    })
  }
}
