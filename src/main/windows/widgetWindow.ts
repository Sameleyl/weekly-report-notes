import { BrowserWindow, screen } from 'electron'
import path from 'node:path'
import type { SettingRepository } from '../repositories/settingRepository'
import type { BroadcastFn } from '../services/broadcast'
import { logger } from '../utils/logger'
import { PET_FORM_SIZE, type WidgetForm, type WidgetStateDTO, type WidgetStatePatch } from '../../shared/types'
import { isQuitting } from './lifecycle'

const STATE_KEY = 'widget_state'
const PET_STATE_KEY = 'widget_pet_state'
const DEFAULT_WIDTH = 320
const DEFAULT_HEIGHT = 460
const MIN_WIDTH = 260
const MAX_WIDTH = 560
const MIN_OPACITY = 40
const MAX_OPACITY = 100
const MAX_HEIGHT = 10000
/** 置顶级别：宠物恒置顶、卡片唤出/固定置顶统一使用 screen-saver，可挺过 Win+D「显示桌面」。 */
const TOP_LEVEL = 'screen-saver'

interface WorkArea {
  x: number
  y: number
  width: number
  height: number
}

interface Point {
  x: number
  y: number
}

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
 * 浮标位置恢复：落在任一显示器可见区内则沿用原值，否则回退主屏可见点（贴右上、内缩）。
 * 纯函数，便于单测覆盖多显示器断开场景。
 */
export function resolvePetPosition(
  position: Point | null,
  displays: WorkArea[],
  primary: WorkArea,
  size: number
): Point {
  if (position) {
    const visible = displays.some(
      (area) =>
        position.x >= area.x &&
        position.y >= area.y &&
        position.x + size <= area.x + area.width &&
        position.y + size <= area.y + area.height
    )
    if (visible) return { x: Math.round(position.x), y: Math.round(position.y) }
  }
  const fallbackX = clamp(primary.x + primary.width - size - 24, primary.x, primary.x + primary.width - size)
  const fallbackY = clamp(primary.y + 24, primary.y, primary.y + primary.height - size)
  return { x: fallbackX, y: fallbackY }
}

/**
 * 桌面待办组件窗口：无边框半透明常驻卡片，可在「浮标（pet）/ 卡片（card）」两形态间切换。
 * 位置/宽度/不透明度/显隐/置顶持久化到设置表；形态（form）仅运行期内存态，每次启动恒为 pet。
 * 内容复用既有 Todo 数据（通过 IPC 同源）。
 */
export class WidgetWindowController {
  private win: BrowserWindow | null = null
  private state: WidgetStateDTO
  private petPosition: Point | null
  private cardBounds: Electron.Rectangle | null = null
  /** 形态切换期间的写回守卫：屏蔽 setBounds 触发的 move/resize 误持久化。 */
  private switching = false
  /** 快捷键唤出卡片触发的一次性置顶标志（仅内存态，不持久化）。 */
  private summonedTop = false
  /** 可见性变化回调，用于同步托盘菜单勾选态。 */
  onVisibilityChange: ((visible: boolean) => void) | null = null

  constructor(
    private readonly settings: SettingRepository,
    private readonly broadcast?: BroadcastFn
  ) {
    this.state = this.loadState()
    this.petPosition = this.loadPetPosition()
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
      pinned: false,
      form: 'pet'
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
        pinned: typeof parsed.pinned === 'boolean' ? parsed.pinned : defaults.pinned,
        form: 'pet'
      }
    } catch {
      return defaults
    }
  }

  private loadPetPosition(): Point | null {
    const raw = this.settings.get(PET_STATE_KEY)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as Partial<Point>
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return { x: parsed.x, y: parsed.y }
      }
      return null
    } catch {
      return null
    }
  }

  /** 仅持久化卡片态字段，不落 form（D2）。 */
  private persist(): void {
    const { x, y, width, opacity, visible, pinned } = this.state
    this.settings.set(STATE_KEY, JSON.stringify({ x, y, width, opacity, visible, pinned }))
  }

  private persistPet(): void {
    if (!this.petPosition) return
    this.settings.set(PET_STATE_KEY, JSON.stringify(this.petPosition))
  }

  private currentPetPosition(): Point {
    const displays = screen.getAllDisplays().map((display) => display.workArea)
    const primary = screen.getPrimaryDisplay().workArea
    return resolvePetPosition(this.petPosition, displays, primary, PET_FORM_SIZE)
  }

  getState(): WidgetStateDTO {
    return { ...this.state }
  }

  private browserWindow(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const pet = this.state.form === 'pet'
    const petPos = this.currentPetPosition()
    const win = new BrowserWindow({
      width: pet ? PET_FORM_SIZE : this.state.width,
      height: pet ? PET_FORM_SIZE : DEFAULT_HEIGHT,
      x: pet ? petPos.x : this.state.x,
      y: pet ? petPos.y : this.state.y,
      minWidth: pet ? PET_FORM_SIZE : MIN_WIDTH,
      maxWidth: pet ? PET_FORM_SIZE : MAX_WIDTH,
      minHeight: pet ? PET_FORM_SIZE : 220,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: !pet,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: pet || this.state.pinned,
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
    // 置顶：使用 screen-saver 级别，可挺过 Win+D「显示桌面」；宠物态恒置顶，卡片态按 pinned。
    if (pet || this.state.pinned) win.setAlwaysOnTop(true, TOP_LEVEL)
    win.on('move', () => {
      if (this.switching) return
      const [x, y] = win.getPosition()
      if (this.state.form === 'pet') {
        this.petPosition = { x, y }
        this.persistPet()
      } else {
        this.state.x = x
        this.state.y = y
        this.persist()
      }
    })
    win.on('resize', () => {
      // 仅卡片态且非切换过程中持久化宽度，避免浮标尺寸污染卡片宽度（R1）。
      if (this.switching || this.state.form !== 'card') return
      const [width] = win.getSize()
      this.state.width = width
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

  /** 按当前 form 摆放尺寸与约束（展示前 / 形态切换共用）。 */
  private applyFormGeometry(win: BrowserWindow): void {
    if (win.isDestroyed()) return
    this.switching = true
    try {
      if (this.state.form === 'pet') {
        const petPos = this.currentPetPosition()
        win.setResizable(false)
        win.setMinimumSize(PET_FORM_SIZE, PET_FORM_SIZE)
        win.setMaximumSize(PET_FORM_SIZE, PET_FORM_SIZE)
        win.setAlwaysOnTop(true, TOP_LEVEL)
        win.setBounds({ x: petPos.x, y: petPos.y, width: PET_FORM_SIZE, height: PET_FORM_SIZE })
      } else {
        win.setMaximumSize(MAX_WIDTH, MAX_HEIGHT)
        win.setMinimumSize(MIN_WIDTH, 220)
        win.setResizable(true)
        win.setBounds({ x: this.state.x, y: this.state.y, width: this.state.width, height: DEFAULT_HEIGHT })
        const top = this.state.pinned || this.summonedTop
        win.setAlwaysOnTop(top, top ? TOP_LEVEL : 'normal')
      }
    } catch (error) {
      logger.warn('widget apply geometry failed', {
        form: this.state.form,
        message: error instanceof Error ? error.message : String(error)
      })
    } finally {
      this.switching = false
    }
  }

  show(focus = false): WidgetStateDTO {
    const win = this.browserWindow()
    if (!win.isVisible()) this.applyFormGeometry(win)
    this.state.visible = true
    this.persist()
    this.notifyVisibility(true)
    // 宠物态任何显示路径均不抢占输入焦点
    const effectiveFocus = this.state.form === 'pet' ? false : focus
    if (win.isVisible()) {
      if (effectiveFocus) win.focus()
    } else if (effectiveFocus) {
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
    this.summonedTop = false
    this.state.visible = false
    this.persist()
    this.notifyVisibility(false)
    return this.getState()
  }

  applyState(patch: WidgetStatePatch): WidgetStateDTO {
    const win = this.browserWindow()
    const isPet = this.state.form === 'pet'
    let persistCards = false

    if (patch.width !== undefined && !isPet) {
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
    if (typeof patch.pinned === 'boolean' && !isPet) {
      this.state.pinned = patch.pinned
      // 手动切换固定偏好时清除一次性唤出置顶，按用户偏好生效
      this.summonedTop = false
      persistCards = true
    }
    if (patch.visible === false) {
      this.summonedTop = false
    }

    if (!win.isDestroyed()) {
      const [currentWidth, currentHeight] = win.getSize()
      const [currentX, currentY] = win.getPosition()
      let nextX = currentX
      let nextY = currentY

      if (patch.x !== undefined || patch.y !== undefined) {
        if (isPet) {
          nextX = patch.x !== undefined ? Math.round(patch.x) : currentX
          nextY = patch.y !== undefined ? Math.round(patch.y) : currentY
          this.petPosition = { x: nextX, y: nextY }
          this.persistPet()
        } else {
          this.state.x = patch.x !== undefined ? Math.round(patch.x) : this.state.x
          this.state.y = patch.y !== undefined ? Math.round(patch.y) : this.state.y
          nextX = this.state.x
          nextY = this.state.y
          persistCards = true
        }
      }

      try {
        win.setBounds({
          x: nextX,
          y: nextY,
          width: isPet ? PET_FORM_SIZE : patch.width !== undefined ? this.state.width : currentWidth,
          height: isPet ? PET_FORM_SIZE : currentHeight
        })
      } catch (error) {
        logger.warn('widget setBounds failed', {
          message: error instanceof Error ? error.message : String(error)
        })
      }

      if (typeof patch.visible === 'boolean') {
        if (patch.visible) {
          if (isPet) {
            win.showInactive()
          } else {
            win.show()
            win.focus()
          }
        } else {
          win.hide()
        }
      }
      if (typeof patch.pinned === 'boolean' && !isPet) {
        win.setAlwaysOnTop(this.state.pinned, this.state.pinned ? TOP_LEVEL : 'normal')
      }
    }
    if (typeof patch.visible === 'boolean') this.notifyVisibility(patch.visible)
    if (persistCards) this.persist()
    return this.getState()
  }

  /**
   * 形态切换：切换窗口约束/尺寸/置顶并广播 `widget:form-changed`。
   * - 默认（IPC `widget:setForm`）：forceTop=false、focus=false → 不强制置顶、不聚焦（showInactive）。
   * - 快捷键唤出：`{ forceTop: true, focus: true }` → 卡片 screen-saver 置顶并 show()+focus()。
   * - 宠物分支恒 `screen-saver` 置顶并清 `summonedTop`，不抢焦点。
   */
  setForm(
    form: WidgetForm,
    opts: { forceTop?: boolean; focus?: boolean } = {}
  ): WidgetStateDTO {
    const forceTop = opts.forceTop === true
    // 宠物态任何路径不得抢占输入焦点，即使调用方传入 focus
    const focus = form === 'pet' ? false : opts.focus === true
    if (this.state.form === form && !forceTop && !focus) return this.getState()
    const win = this.browserWindow()
    if (win.isDestroyed()) return this.getState()

    this.switching = true
    try {
      if (form === 'pet') {
        this.summonedTop = false
        this.cardBounds = win.getBounds()
        win.setResizable(false)
        win.setMinimumSize(PET_FORM_SIZE, PET_FORM_SIZE)
        win.setMaximumSize(PET_FORM_SIZE, PET_FORM_SIZE)
        win.setAlwaysOnTop(true, TOP_LEVEL)
        const petPos = this.currentPetPosition()
        win.setBounds({ x: petPos.x, y: petPos.y, width: PET_FORM_SIZE, height: PET_FORM_SIZE })
      } else {
        win.setMaximumSize(MAX_WIDTH, MAX_HEIGHT)
        win.setMinimumSize(MIN_WIDTH, 220)
        win.setResizable(true)
        const bounds = this.cardBounds ?? {
          x: this.state.x,
          y: this.state.y,
          width: this.state.width,
          height: DEFAULT_HEIGHT
        }
        win.setBounds({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height })
        const top = forceTop || this.state.pinned || this.summonedTop
        win.setAlwaysOnTop(top, top ? TOP_LEVEL : 'normal')
        if (forceTop) this.summonedTop = true
      }
      this.state.form = form
    } catch (error) {
      // 切换失败保持原形态，不广播事件（契约 §1）。
      logger.warn('widget setForm failed', {
        form,
        message: error instanceof Error ? error.message : String(error)
      })
      this.switching = false
      return this.getState()
    }

    this.switching = false
    this.persist()
    this.broadcast?.('widget:form-changed', { form })
    if (!win.isDestroyed()) {
      if (focus) {
        win.show()
        win.focus()
      } else {
        win.showInactive()
      }
    }
    return this.getState()
  }

  /** 快捷键唤出卡片：强制 screen-saver 置顶、show()+focus() 并恢复可见态。 */
  private activateCard(): void {
    this.summonedTop = true
    this.setForm('card', { forceTop: true, focus: true })
    const win = this.win
    if (win && !win.isDestroyed() && win.isVisible()) {
      this.state.visible = true
      this.persist()
      this.notifyVisibility(true)
    }
  }

  /** 切换形态入口（全局快捷键）：隐藏→唤出卡片；可见 pet→card；可见 card→pet。 */
  toggleForm(): WidgetStateDTO {
    const win = this.browserWindow()
    if (!win.isVisible()) {
      this.activateCard()
      return this.getState()
    }
    if (this.state.form === 'pet') {
      return this.setForm('card', { forceTop: true, focus: true })
    }
    return this.setForm('pet')
  }

  /** 启动时恒为浮标态，并按上次可见状态恢复组件（不抢占焦点）。 */
  restoreOnStartup(): void {
    this.state.form = 'pet'
    if (!this.state.visible) return
    this.show(false)
  }
}
