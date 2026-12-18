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

    focus(): void {
      this.focusCalls += 1
    }

    restore(): void {}
    loadURL(): void {}
    loadFile(): void {}

    getPosition(): [number, number] {
      return [this.bounds.x, this.bounds.y]
    }

    getSize(): [number, number] {
      return [this.bounds.width, this.bounds.height]
    }

    getBounds(): Bounds {
      return { ...this.bounds }
    }

    /** 同步触发 resize/move，模拟 setBounds 引起的尺寸事件。 */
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
import { resolvePetPosition, WidgetWindowController } from '../../src/main/windows/widgetWindow'
import { validateSetForm } from '../../src/main/ipc/validate'

class FakeSettings {
  store = new Map<string, string>()
  get(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null
  }
  set(key: string, value: string): void {
    this.store.set(key, value)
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

function cardState(settings: FakeSettings): { width: number; form?: string; summonedTop?: string } {
  return JSON.parse(settings.get('widget_state') ?? '{}') as {
    width: number
    form?: string
    summonedTop?: string
  }
}

beforeEach(() => {
  hoisted.instances.length = 0
})

describe('WidgetWindowController 形态切换与持久化', () => {
  it('切回浮标后卡片 width 不被浮标尺寸污染（switching 守卫 + form 判定）', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)

    controller.setForm('card')
    controller.applyState({ width: 400 })
    expect(cardState(settings).width).toBe(400)

    controller.setForm('pet')
    expect(controller.getState().form).toBe('pet')
    expect(cardState(settings).width).toBe(400)
  })

  it('浮标态拖拽只写 widget_pet_state，不污染卡片 x/y', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.setForm('card')
    controller.applyState({ x: 300, y: 200 })

    const cardBefore = JSON.parse(settings.get('widget_state') ?? '{}') as { x: number; y: number }
    controller.setForm('pet')
    controller.applyState({ x: 120, y: 80 })

    const pet = JSON.parse(settings.get('widget_pet_state') ?? '{}') as { x: number; y: number }
    expect(pet).toEqual({ x: 120, y: 80 })
    const cardAfter = JSON.parse(settings.get('widget_state') ?? '{}') as { x: number; y: number }
    expect(cardAfter.x).toBe(cardBefore.x)
    expect(cardAfter.y).toBe(cardBefore.y)
  })

  it('persist 不写入 form 与 summonedTop', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    controller.toggleForm()
    const persisted = cardState(settings)
    expect(persisted.form).toBeUndefined()
    expect(persisted.summonedTop).toBeUndefined()
  })
})

describe('宠物形态恒 screen-saver 置顶且不抢焦点', () => {
  it('启动恢复：宠物 setAlwaysOnTop(true, screen-saver)、showInactive、不 focus', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    expect(controller.getState().form).toBe('pet')
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(0)
    expect(win.showCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
    expect(win.options.skipTaskbar).toBe(true)
    expect(win.options.alwaysOnTop).toBe(true)
  })

  it('隐藏后托盘 show(true) 宠物仍强制 showInactive 且置顶', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    controller.hide()
    resetWindowLog(win)

    controller.show(true)
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(0)
    expect(win.showCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
  })

  it('applyState visible=true 宠物走 showInactive，不 focus', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    controller.hide()
    resetWindowLog(win)

    controller.applyState({ visible: true })
    expect(win.focusCalls).toBe(0)
    expect(win.showCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
  })

  it('宠物态忽略 pinned 补丁，保持恒置顶偏好', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    resetWindowLog(win)

    controller.applyState({ pinned: true })
    expect(controller.getState().pinned).toBe(false)
    expect(win.alwaysOnTopCalls).toHaveLength(0)
  })
})

describe('快捷键唤出与 pinned 解耦', () => {
  it('隐藏态 toggleForm：设为 card + screen-saver 置顶 + show()+focus()', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.hide()

    controller.toggleForm()
    const win = latestWindow()
    expect(controller.getState().form).toBe('card')
    expect(controller.getState().visible).toBe(true)
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(1)
    expect(win.showCalls).toBe(1)
  })

  it('可见宠物态 toggleForm：切 card + screen-saver + focus', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    resetWindowLog(win)

    controller.toggleForm()
    expect(controller.getState().form).toBe('card')
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(1)
    expect(win.showCalls).toBe(1)
  })

  it('可见卡片态 toggleForm：收起回 pet + 恒置顶 + showInactive 不 focus', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    controller.toggleForm()
    const win = latestWindow()
    resetWindowLog(win)

    controller.toggleForm()
    expect(controller.getState().form).toBe('pet')
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(0)
    expect(win.showCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
  })

  it('未 pinned 卡片被快捷键唤出仍置顶；手动取消固定切回 normal；隐藏后再唤出再次置顶', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    expect(controller.getState().pinned).toBe(false)

    controller.toggleForm() // pet → card（summonedTop）
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })

    resetWindowLog(win)
    controller.applyState({ pinned: false }) // 用户手动取消固定
    expect(lastTop(win)).toEqual({ flag: false, level: 'normal' })
    expect(controller.getState().pinned).toBe(false)

    controller.hide()
    resetWindowLog(win)
    controller.toggleForm() // 隐藏态再次快捷键唤出
    expect(controller.getState().form).toBe('card')
    expect(lastTop(win)).toEqual({ flag: true, level: 'screen-saver' })
    expect(win.focusCalls).toBe(1)
    expect(win.showCalls).toBe(1)
  })

  it('hide 重置 summonedTop：卡片唤出后隐藏，托盘 show(true) 不保留一次性置顶', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    controller.toggleForm() // 卡片唤出置顶（pinned=false）
    const win = latestWindow()
    controller.hide()
    resetWindowLog(win)

    controller.show(true)
    expect(lastTop(win)).toEqual({ flag: false, level: 'normal' })
    expect(win.focusCalls).toBe(1)
  })

  it('widget:setForm 默认 opts 不强制置顶不聚焦', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)
    controller.restoreOnStartup()
    const win = latestWindow()
    resetWindowLog(win)

    controller.setForm('card')
    expect(lastTop(win)).toEqual({ flag: false, level: 'normal' })
    expect(win.focusCalls).toBe(0)
    expect(win.showInactiveCalls).toBe(1)
  })
})

describe('resolvePetPosition', () => {
  const primary = { x: 0, y: 0, width: 1920, height: 1080 }
  const displays = [primary]

  it('可见区内沿用原坐标', () => {
    expect(resolvePetPosition({ x: 100, y: 120 }, displays, primary, 56)).toEqual({ x: 100, y: 120 })
  })

  it('越界坐标回退主屏可见点', () => {
    const fallback = resolvePetPosition({ x: 5000, y: 5000 }, displays, primary, 56)
    expect(fallback).toEqual({ x: 1920 - 56 - 24, y: 24 })
  })

  it('无历史坐标回退主屏可见点', () => {
    expect(resolvePetPosition(null, displays, primary, 56)).toEqual({ x: 1920 - 56 - 24, y: 24 })
  })
})

describe('validateSetForm', () => {
  it('接受合法形态', () => {
    expect(validateSetForm({ form: 'pet' })).toEqual({ form: 'pet' })
    expect(validateSetForm({ form: 'card' })).toEqual({ form: 'card' })
  })

  it('非法形态抛校验错误', () => {
    expect(() => validateSetForm({ form: 'mini' })).toThrowError()
    try {
      validateSetForm({})
    } catch (error) {
      expect((error as { code?: string }).code).toBe('ERR_VALIDATION_001')
    }
  })
})
