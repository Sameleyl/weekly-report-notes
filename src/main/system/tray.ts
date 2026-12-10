import { Menu, Tray, nativeImage } from 'electron'
import { logger } from '../utils/logger'
import { resourcePath } from '../utils/resources'

export interface TrayDeps {
  showMain: () => void
  generateSummary: () => void
  openReminder: () => void
  getWidgetVisible: () => boolean
  toggleWidget: (visible: boolean) => void
  getAutoLaunch: () => boolean
  toggleAutoLaunch: (enabled: boolean) => void
  quit: () => void
}

export interface TrayHandle {
  tray: Tray
  /** 同步托盘菜单里「显示桌面组件」的勾选态。 */
  refreshWidgetVisibility: (visible: boolean) => void
}

export function createTray(deps: TrayDeps): TrayHandle | null {
  try {
    const icon = nativeImage.createFromPath(resourcePath('icon.ico'))
    const tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    tray.setToolTip('周报便签')
    const menu = Menu.buildFromTemplate([
      { label: '打开主窗口', click: () => deps.showMain() },
      { label: '打开提醒小窗', click: () => deps.openReminder() },
      { label: '手动生成当周汇总', click: () => deps.generateSummary() },
      {
        label: '显示桌面组件',
        type: 'checkbox',
        checked: deps.getWidgetVisible(),
        click: (item) => {
          try {
            deps.toggleWidget(item.checked)
          } catch (error) {
            logger.warn('tray toggle widget failed', {
              message: error instanceof Error ? error.message : String(error)
            })
          }
        }
      },
      { type: 'separator' },
      {
        label: '开机自启',
        type: 'checkbox',
        checked: deps.getAutoLaunch(),
        click: (item) => {
          try {
            deps.toggleAutoLaunch(item.checked)
          } catch (error) {
            logger.warn('tray toggle auto launch failed', {
              message: error instanceof Error ? error.message : String(error)
            })
          }
        }
      },
      { type: 'separator' },
      { label: '退出', click: () => deps.quit() }
    ])
    tray.setContextMenu(menu)
    const widgetItem = menu.items.find((item) => item.label === '显示桌面组件')
    tray.on('double-click', () => deps.showMain())
    return {
      tray,
      refreshWidgetVisibility: (visible: boolean) => {
        if (widgetItem) widgetItem.checked = visible
      }
    }
  } catch (error) {
    logger.error('create tray failed', {
      message: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}
