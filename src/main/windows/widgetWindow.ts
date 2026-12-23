import { BrowserWindow, screen } from 'electron'
import path from 'node:path'
import type { SettingRepository } from '../repositories/settingRepository'
import { logger } from '../utils/logger'
import type { WidgetStateDTO, WidgetStatePatch } from '../../shared/types'
import { isQuitting } from './lifecycle'

const STATE_KEY = 'widget_state'
const DEFAULT_WIDTH = 320
const DEFAULT_HEIGHT = 460
const MIN_WIDTH = 260
const MAX_WIDTH = 560
const MIN_OPACITY = 40
const MAX_OPACITY = 100
const MAX_HEIGHT = 10000
/** 置顶级别：卡片固定置顶使用 screen-saver，可挺过 Win+D「显示桌面」。 */
const TOP_LEVEL = 'screen-saver'

function preloadPath(): string {
  return path.join(__dirname, '../preload/index.js')
}

function loadRenderer(win: BrowserWindow, file: string): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) void win.loadURL(`${devUrl.replace(/\/$/, '')}/${file}`)
  else void win.loadFile(path.join(__dirname, '../renderer', file))
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

/**
 * 桌面待办卡片窗口：无边框半透明常驻卡片（原桌面组件卡片形态）。
 * 位置/宽度/不透明度/显隐/置顶持久化到 `widget_state`；不读写任何宠物旧键，
 * 宠物展示由 Pet Subsystem 独立承载。
 */
export class WidgetWindowController {
  private win: BrowserWindow | null = null
  private state: WidgetStateDTO
  /** 可见性变化回调，用于同步托盘菜单勾选态。 */
  onVisibilityChange: ((visible: boolean) => void) | null = null

  constructor(private readonly settings: SettingRepository) {
    this.state = this.loadState()
  }

  private notifyVisibility(visible: boolean): void {
    this.onVisibilityChange?.(visible)
  }

  private loadState(): WidgetStateDTO {
    const area = screen.getPrimaryDisplay().workArea
    const defaults: WidgetStateDTO = {
      x: clamp(area.x + area.width - DEFAULT_WIDTH - 24, area.x, area.x + area.width - DEFAULT_WIDTH),
      y: clamp(area.y + 72, area.y, area.y + area.height - DEFAULT_HEIGHT),
      width: DEFAULT_WIDTH,
      opacity: 94,
      visible: true,
      pinned: false
    }
    const raw = this.settings.get(STATE_KEY)
    if (!raw) return defaults
    try {
      const parsed = JSON.parse(raw) as Partial<WidgetStateDTO>
      return {
        x: typeof parsed.x === 'number' ? parsed.x : defaults.x,
        y: typeof parsed.y === 'number' ? parsed.y : defaults.y,
        width: typeof parsed.width === 'number' ? parsed.width : defaults.width,
        opacity: typeof parsed.opacity === 'number' ? parsed.opacity : defaults.opacity,
        visible: typeof parsed.visible === 'boolean' ? parsed.visible : defaults.visible,
        pinned: typeof parsed.pinned === 'boolean' ? parsed.pinned : defaults.pinned
      }
    } catch {
      return defaults
    }
  }

  /** 仅持久化卡片字段。 */
  private persist(): void {
    const { x, y, width, opacity, visible, pinned } = this.state
    this.settings.set(STATE_KEY, JSON.stringify({ x, y, width, opacity, visible, pinned }))
  }

  getState(): WidgetStateDTO {
    return { ...this.state }
  }

  private browserWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const win = new BrowserWindow({
      width: this.state.width,
      height: DEFAULT_HEIGHT,
      x: this.state.x,
      y: this.state.y,
      minWidth: MIN_WIDTH,
      maxWidth: MAX_WIDTH,
      minHeight: 220,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: true,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: this.state.pinned,
      show: false,
      title: '桌面组件',
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    win.setMenu(null)
    if (this.state.pinned) win.setAlwaysOnTop(true, TOP_LEVEL)
    win.on('move', () => {
      const [x, y] = win.getPosition()
      this.state.x = x
      this.state.y = y
      this.persist()
    })
    win.on('resize', () => {
      const [width] = win.getSize()
      this.state.width = clamp(width, MIN_WIDTH, MAX_WIDTH)
      this.persist()
    })
    // Win+D「显示桌面」会最小化/隐藏组件窗口；若处于可见态则立即恢复，使其在桌面保持可见。
    win.on('minimize', () => {
      setTimeout(() => {
        if (this.win && !this.win.isDestroyed() && this.state.visible) {
          this.win.restore()
          this.win.showInactive()
        }
      }, 0)
    })
    win.on('hide', () => {
      if (isQuitting() || !this.state.visible) return
      setTimeout(() => {
        try {
          if (this.win && !this.win.isDestroyed() && this.state.visible) this.win.showInactive()
        } catch {
          // 窗口销毁中的恢复失败可忽略
        }
      }, 0)
    })
    win.on('closed', () => {
      this.win = null
    })
    loadRenderer(win, 'widget.html')
    this.win = win
    return win
  }

  show(focus = false): WidgetStateDTO {
    const win = this.browserWindow()
    this.state.visible = true
    this.persist()
    this.notifyVisibility(true)
    if (win.isVisible()) {
      if (focus) win.focus()
    } else if (focus) {
      win.show()
      win.focus()
    } else if (win.webContents.isLoading()) {
      win.once('ready-to-show', () => {
        if (this.state.visible) win.showInactive()
      })
    } else {
      win.showInactive()
    }
    return this.getState()
  }

  hide(): WidgetStateDTO {
    if (this.win && !this.win.isDestroyed()) this.win.hide()
    this.state.visible = false
    this.persist()
    this.notifyVisibility(false)
    return this.getState()
  }

  applyState(patch: WidgetStatePatch): WidgetStateDTO {
    const win = this.browserWindow()
    let persistCards = false

    if (patch.width !== undefined) {
      this.state.width = clamp(patch.width, MIN_WIDTH, MAX_WIDTH)
      persistCards = true
    }
    if (patch.opacity !== undefined) {
      this.state.opacity = clamp(patch.opacity, MIN_OPACITY, MAX_OPACITY)
      persistCards = true
    }
    if (typeof patch.visible === 'boolean') {
      this.state.visible = patch.visible
      persistCards = true
    }
    if (typeof patch.pinned === 'boolean') {
      this.state.pinned = patch.pinned
      persistCards = true
    }

    if (!win.isDestroyed()) {
      const [currentWidth, currentHeight] = win.getSize()
      const [currentX, currentY] = win.getPosition()
      let nextX = currentX
      let nextY = currentY

      if (patch.x !== undefined || patch.y !== undefined) {
        this.state.x = patch.x !== undefined ? Math.round(patch.x) : this.state.x
        this.state.y = patch.y !== undefined ? Math.round(patch.y) : this.state.y
        nextX = this.state.x
        nextY = this.state.y
        persistCards = true
      }

      try {
        win.setBounds({
          x: nextX,
          y: nextY,
          width: patch.width !== undefined ? this.state.width : currentWidth,
          height: currentHeight
        })
      } catch (error) {
        logger.warn('widget setBounds failed', {
          message: error instanceof Error ? error.message : String(error)
        })
      }

      if (typeof patch.visible === 'boolean') {
        if (patch.visible) {
          win.show()
          win.focus()
        } else {
          win.hide()
        }
      }
      if (typeof patch.pinned === 'boolean') {
        win.setAlwaysOnTop(this.state.pinned, this.state.pinned ? TOP_LEVEL : 'normal')
      }
    }
    if (typeof patch.visible === 'boolean') this.notifyVisibility(patch.visible)
    if (persistCards) this.persist()
    return this.getState()
  }

  /** 启动时按上次可见状态恢复桌面卡片（不抢占焦点）。 */
  restoreOnStartup(): void {
    if (!this.state.visible) return
    this.show(false)
  }
}
