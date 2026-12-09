import { Menu, Tray, nativeImage } from 'electron'
import { logger } from '../utils/logger'
import { resourcePath } from '../utils/resources'

export interface TrayDeps {
  showMain: () => void
  openReminder: () => void
  generateSummary: () => void
  getAutoLaunch: () => boolean
  toggleAutoLaunch: (enabled: boolean) => void
  quit: () => void
}

export function createTray(deps: TrayDeps): Tray | null {
  try {
    const icon = nativeImage.createFromPath(resourcePath('icon.ico'))
    const tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
    tray.setToolTip('周报便签')
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开主窗口', click: () => deps.showMain() },
        { label: '打开提醒小窗', click: () => deps.openReminder() },
        { label: '手动生成当周汇总', click: () => deps.generateSummary() },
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
    )
    tray.on('double-click', () => deps.showMain())
    return tray
  } catch (error) {
    logger.error('create tray failed', {
      message: error instanceof Error ? error.message : String(error)
    })
    return null
  }
}
