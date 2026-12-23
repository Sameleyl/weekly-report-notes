import { Menu, Tray, nativeImage } from 'electron'
import { logger } from '../utils/logger'
import { appIconImage } from '../utils/resources'

export interface TrayDeps {
  showMain: () => void
  generateSummary: () => void
  getPetVisible: () => boolean
  togglePetVisible: (visible: boolean) => void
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
  /** 同步托盘菜单里「显示桌面宠物」的勾选态。 */
  refreshPetVisibility: (visible: boolean) => void
}

export function createTray(deps: TrayDeps): TrayHandle | null {
  try {
    const icon = appIconImage()
    const tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    tray.setToolTip('周报便签')
    const menu = Menu.buildFromTemplate([
      { label: '打开主窗口', click: () => deps.showMain() },
      { label: '手动生成当周汇总', click: () => deps.generateSummary() },
      {
        label: '显示桌面宠物',
        type: 'checkbox',
        checked: deps.getPetVisible(),
        click: (item) => {
          try {
            deps.togglePetVisible(item.checked)
          } catch (error) {
            logger.warn('tray toggle pet failed', {
              message: error instanceof Error ? error.message : String(error)
            })
          }
        }
      },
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
    const petItem = menu.items.find((item) => item.label === '显示桌面宠物')
    tray.on('double-click', () => deps.showMain())
    return {
      tray,
      refreshWidgetVisibility: (visible: boolean) => {
        if (widgetItem) widgetItem.checked = visible
      },
      refreshPetVisibility: (visible: boolean) => {
        if (petItem) petItem.checked = visible
      }
    }
  } catch (error) {
    logger.error('create tray failed', {
      message: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}
