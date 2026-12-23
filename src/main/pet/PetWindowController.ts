import { BrowserWindow, screen } from 'electron'
import path from 'node:path'
import type { PetInstanceState } from '../../shared/types'
import type { Point } from './physics'
import { clampToWorkArea, type WorkArea } from './physics'
import { clampDragOffset, type PetBodyRect } from '../../shared/petDock'
import { logger } from '../utils/logger'

export interface PetDragInput {
  phase: 'start' | 'move' | 'end'
  screenX: number
  screenY: number
}

export interface PetDragContext {
  /** 人物在窗口内的范围。 */
  body: PetBodyRect
  /** 按下时人物已有的平移量（贴边状态下抓起时非 0）。 */
  startOffset: Point
}

export interface PetDragResult extends Point {
  offsetX: number
  offsetY: number
}

export interface PetControllerHooks {
  onPositionChange?: (position: Point) => void
  onDragEnd?: (velocity: { vx: number; vy: number }, offset: Point) => void
  onClosed?: () => void
}

const DRAG_VELOCITY_WINDOW_MS = 100

function preloadPath(): string {
  return path.join(__dirname, '../preload/index.js')
}

function loadRenderer(win: BrowserWindow, file: string, query: Record<string, string>): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    const search = new URLSearchParams(query).toString()
    void win.loadURL(`${devUrl.replace(/\/$/, '')}/${file}${search ? `?${search}` : ''}`)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer', file), { query })
  }
}

function currentWorkArea(): WorkArea {
  try {
    return screen.getPrimaryDisplay().workArea
  } catch {
    return { x: 0, y: 0, width: 1920, height: 1080 }
  }
}

function workAreaAt(screenX: number, screenY: number): WorkArea {
  try {
    const display = screen.getDisplayNearestPoint({ x: Math.round(screenX), y: Math.round(screenY) })
    if (display?.workArea) return display.workArea
  } catch {
    // 忽略显示器查询失败，回退主屏
  }
  return currentWorkArea()
}

interface DragSession {
  startScreen: Point
  startWindow: Point
  startOffset: Point
  samples: Array<{ x: number; y: number; t: number }>
}

/**
 * 单实例宠物窗口宿主：透明置顶窗、点击穿透/命中开关、拖拽与位置操作。
 * 只负责窗口/位置/显隐；不读写业务数据库、不计算提醒规则。
 */
export class PetWindowController {
  private win: BrowserWindow | null = null
  private visible: boolean
  private size: number
  private dragSession: DragSession | null = null
  private destroyed = false

  constructor(
    private readonly instanceId: string,
    initial: Pick<PetInstanceState, 'position' | 'size' | 'visible'>,
    private readonly hooks: PetControllerHooks = {}
  ) {
    this.visible = initial.visible
    this.size = initial.size
    this.win = this.createWindow(initial)
  }

  private createWindow(initial: Pick<PetInstanceState, 'position' | 'size' | 'visible'>): BrowserWindow {
    const win = new BrowserWindow({
      width: initial.size,
      height: initial.size,
      x: Math.round(initial.position.x),
      y: Math.round(initial.position.y),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: false,
      show: false,
      title: '桌面宠物',
      webPreferences: {
        preload: preloadPath(),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    win.setMenu(null)
    win.setAlwaysOnTop(true, 'screen-saver')
    // 默认整窗穿透，渲染层命中后再关闭穿透。
    win.setIgnoreMouseEvents(true, { forward: true })
    win.on('closed', () => {
      this.win = null
      this.destroyed = true
      this.hooks.onClosed?.()
    })
    loadRenderer(win, 'pet.html', { instanceId: this.instanceId })
    if (initial.visible) win.showInactive()
    return win
  }

  getInstanceId(): string {
    return this.instanceId
  }

  getSize(): number {
    return this.size
  }

  isDestroyed(): boolean {
    return this.destroyed || !this.win || this.win.isDestroyed()
  }

  isVisible(): boolean {
    if (this.isDestroyed()) return false
    return this.win!.isVisible()
  }

  setIgnoreMouse(ignore: boolean): boolean {
    if (this.isDestroyed()) return false
    try {
      this.win!.setIgnoreMouseEvents(ignore, { forward: true })
      return true
    } catch (error) {
      logger.warn('pet setIgnoreMouseEvents failed', {
        instanceId: this.instanceId,
        message: error instanceof Error ? error.message : String(error)
      })
      return false
    }
  }

  getPosition(): Point {
    if (this.isDestroyed()) return { x: 0, y: 0 }
    const [x, y] = this.win!.getPosition()
    return { x, y }
  }

  setBounds(position: Point): Point {
    if (this.isDestroyed()) return { x: 0, y: 0 }
    const next = { x: Math.round(position.x), y: Math.round(position.y) }
    try {
      this.win!.setBounds({ x: next.x, y: next.y, width: this.size, height: this.size })
    } catch (error) {
      logger.warn('pet setBounds failed', {
        instanceId: this.instanceId,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    return next
  }

  showInactive(): void {
    if (this.isDestroyed()) return
    this.visible = true
    try {
      this.win!.showInactive()
    } catch (error) {
      logger.warn('pet showInactive failed', {
        instanceId: this.instanceId,
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

  hide(): void {
    this.visible = false
    if (this.isDestroyed()) return
    try {
      this.win!.hide()
    } catch (error) {
      logger.warn('pet hide failed', {
        instanceId: this.instanceId,
        message: error instanceof Error ? error.message : String(error)
      })
    }
  }

  destroy(): void {
    this.destroyed = true
    this.dragSession = null
    const win = this.win
    this.win = null
    if (win && !win.isDestroyed()) {
      try {
        win.destroy()
      } catch {
        // 销毁失败忽略
      }
    }
  }

  /**
   * 拖拽：start 记录起点，move 跟随指针并按所在屏 workArea 夹取，end 估算速度供甩抛。
   * 窗口被夹取后多出来的位移以 offset 返回，由渲染层平移人物，使其能真正碰到屏幕边缘。
   */
  handleDrag(input: PetDragInput, context: PetDragContext): PetDragResult {
    if (this.isDestroyed()) return { x: 0, y: 0, offsetX: 0, offsetY: 0 }
    if (input.phase === 'start') {
      const startWindow = this.getPosition()
      this.dragSession = {
        startScreen: { x: input.screenX, y: input.screenY },
        startWindow,
        startOffset: { ...context.startOffset },
        samples: [{ x: input.screenX, y: input.screenY, t: Date.now() }]
      }
      return { ...startWindow, offsetX: context.startOffset.x, offsetY: context.startOffset.y }
    }

    if (!this.dragSession) {
      // 缺少 start 时以当前位置起步，避免异常序列导致窗口跳跃
      this.dragSession = {
        startScreen: { x: input.screenX, y: input.screenY },
        startWindow: this.getPosition(),
        startOffset: { ...context.startOffset },
        samples: [{ x: input.screenX, y: input.screenY, t: Date.now() }]
      }
    }

    const session = this.dragSession
    const dx = input.screenX - session.startScreen.x
    const dy = input.screenY - session.startScreen.y
    const raw = {
      x: session.startWindow.x + session.startOffset.x + dx,
      y: session.startWindow.y + session.startOffset.y + dy
    }
    const area = workAreaAt(input.screenX, input.screenY)
    const clamped = clampToWorkArea(raw, area, this.size)
    const offset = clampDragOffset({ x: raw.x - clamped.x, y: raw.y - clamped.y }, context.body, this.size)
    const result: PetDragResult = { ...clamped, offsetX: offset.x, offsetY: offset.y }
    this.setBounds(clamped)
    this.hooks.onPositionChange?.(clamped)

    if (input.phase === 'move') {
      session.samples.push({ x: input.screenX, y: input.screenY, t: Date.now() })
      if (session.samples.length > 2) session.samples.shift()
      return result
    }

    // end：用最近采样估算速度（DIP/秒）
    const samples = session.samples
    let vx = 0
    let vy = 0
    if (samples.length >= 2) {
      const last = samples[samples.length - 1]
      const prev = samples[samples.length - 2]
      const dtMs = last.t - prev.t
      if (dtMs > 0 && dtMs <= DRAG_VELOCITY_WINDOW_MS * 2) {
        vx = ((last.x - prev.x) / dtMs) * 1000
        vy = ((last.y - prev.y) / dtMs) * 1000
      }
    }
    this.dragSession = null
    this.hooks.onDragEnd?.({ vx, vy }, offset)
    return result
  }

  /** 显示器变更后回退到可见区。 */
  applyPosition(position: Point): Point {
    const next = this.setBounds(position)
    this.hooks.onPositionChange?.(next)
    return next
  }

  /** 供测试/外部获取窗口实例（不作为业务接口使用）。 */
  getBrowserWindow(): BrowserWindow | null {
    return this.win
  }

  /** 外部回退可见区时使用主屏工作区（测试友好）。 */
  static primaryWorkArea(): WorkArea {
    return currentWorkArea()
  }
}
