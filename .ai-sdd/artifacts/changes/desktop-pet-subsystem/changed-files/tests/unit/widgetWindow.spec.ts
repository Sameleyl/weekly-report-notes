import { beforeEach, describe, expect, it, vi } from 'vitest'

const hoisted = vi.hoisted(() => {
  const instances: any[] = []
  const primary = { x: 0, y: 0, width: 1920, height: 1080 }
  const screen = {
    getPrimaryDisplay: () => ({ workArea: { ...primary } }),
    getAllDisplays: () => [{ workArea: { ...primary } }]
  }
  return { instances, screen }
})

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

interface TopCall {
  flag: boolean
  level?: string
}

vi.mock('electron', () => {
  class FakeBrowserWindow {
    static instances = hoisted.instances
    private listeners = new Map<string, Array<(...args: unknown[]) => void>>()
    private bounds: Bounds
    private visible = false
    private destroyed = false
    private ignoreCalls: Array<{ ignore: boolean; forward?: boolean }> = []
    readonly options: Record<string, unknown>
    readonly alwaysOnTopCalls: TopCall[] = []
    focusCalls = 0
    showCalls = 0
    showInactiveCalls = 0
    readonly webContents = { isLoading: () => false, isDestroyed: () => false, send: () => undefined }

    constructor(options: Record<string, unknown>) {
      this.options = { ...options }
      this.bounds = {
        x: (options.x as number) ?? 0,
        y: (options.y as number) ?? 0,
        width: (options.width as number) ?? 0,
        height: (options.height as number) ?? 0
      }
      hoisted.instances.push(this)
    }

    on(event: string, listener: (...args: unknown[]) => void): this {
      const list = this.listeners.get(event) ?? []
      list.push(listener)
      this.listeners.set(event, list)
      return this
    }

    once(): this {
      return this
    }

    emit(event: string): void {
      for (const listener of this.listeners.get(event) ?? []) listener()
    }

    setMenu(): void {}
    setResizable(): void {}
    setMinimumSize(): void {}
    setMaximumSize(): void {}

    setAlwaysOnTop(flag: boolean, level?: string): void {
      this.alwaysOnTopCalls.push({ flag, level })
    }

    setIgnoreMouseEvents(ignore: boolean, forward?: { forward?: boolean }): void {
      this.ignoreCalls.push({ ignore, forward: forward?.forward })
    }

    focus(): void {
      this.focusCalls += 1
    }

    restore(): void {}
    loadURL(): void {}
    loadFile(): void {}
    destroy(): void {
      this.destroyed = true
    }

    getPosition(): [number, number] {
      return [this.bounds.x, this.bounds.y]
    }

    getSize(): [number, number] {
      return [this.bounds.width, this.bounds.height]
    }

    getBounds(): Bounds {
      return { ...this.bounds }
    }

    setBounds(next: Partial<Bounds>): void {
      this.bounds = { ...this.bounds, ...next }
      this.emit('resize')
      this.emit('move')
    }

    isDestroyed(): boolean {
      return this.destroyed
    }

    isVisible(): boolean {
      return this.visible
    }

    show(): void {
      this.showCalls += 1
      this.visible = true
    }

    showInactive(): void {
      this.showInactiveCalls += 1
      this.visible = true
    }

    hide(): void {
      this.visible = false
    }
  }
  return { BrowserWindow: FakeBrowserWindow, screen: hoisted.screen }
})

import type { SettingRepository } from '../../src/main/repositories/settingRepository'
import { WidgetWindowController } from '../../src/main/windows/widgetWindow'

class FakeSettings {
  store = new Map<string, string>()
  get(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null
  }
  set(key: string, value: string): void {
    this.store.set(key, value)
  }
  delete(key: string): number {
    return this.store.delete(key) ? 1 : 0
  }
}

function latestWindow(): any {
  expect(hoisted.instances.length).toBeGreaterThan(0)
  return hoisted.instances[hoisted.instances.length - 1]
}

function lastTop(win: any): TopCall | undefined {
  return win.alwaysOnTopCalls[win.alwaysOnTopCalls.length - 1]
}

function resetWindowLog(win: any): void {
  win.alwaysOnTopCalls.length = 0
  win.focusCalls = 0
  win.showCalls = 0
  win.showInactiveCalls = 0
}

function persisted(settings: FakeSettings): Record<string, unknown> {
  return JSON.parse(settings.get('widget_state') ?? '{}') as Record<string, unknown>
}

beforeEach(() => {
  hoisted.instances.length = 0
})

describe('WidgetWindowController 卡片语义', () => {
  it('默认状态为卡片且不包含 form 字段', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    const state = controller.getState()
    expect(state.width).toBeGreaterThan(0)
    expect(state.visible).toBe(true)
    expect('form' in state).toBe(false)
  })

  it('启动恢复按上次可见状态 showInactive 且不抢焦点', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    expect(win.focusCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
    expect(win.options.skipTaskbar).toBe(true)
  })

  it('隐藏后不再恢复卡片', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    controller.hide()
    const win = latestWindow()
    resetWindowLog(win)
    hoisted.instances.length = 0
    const restored = new WidgetWindowController(settings as unknown as SettingRepository)
    restored.restoreOnStartup()
    expect(hoisted.instances.length).toBe(0)
    expect(restored.getState().visible).toBe(false)
  })

  it('applyState 更新宽度/不透明度/置顶并持久化卡片字段', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    resetWindowLog(win)

    controller.applyState({ width: 400, opacity: 80, pinned: true })
    const state = controller.getState()
    expect(state.width).toBe(400)
    expect(state.opacity).toBe(80)
    expect(state.pinned).toBe(true)
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    const data = persisted(settings)
    expect(data.width).toBe(400)
    expect(data.opacity).toBe(80)
    expect(data.pinned).toBe(true)
    expect(data.form).toBeUndefined()
  })

  it('位置持久化只写 widget_state，不写 widget_pet_state', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    controller.applyState({ x: 300, y: 200 })
    const data = persisted(settings)
    expect(data.x).toBe(300)
    expect(data.y).toBe(200)
    expect(settings.get('widget_pet_state')).toBeNull()
  })

  it('pinned=false 时置顶级别回到 normal', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    controller.applyState({ pinned: true })
    resetWindowLog(win)
    controller.applyState({ pinned: false })
    expect(lastTop(win)).toEqual({ flag: false, level: 'normal' })
  })
})
