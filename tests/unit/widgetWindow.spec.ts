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

vi.mock('electron', () => {
  class FakeBrowserWindow {
    static instances = hoisted.instances
    private listeners = new Map<string, Array<(...args: unknown[]) => void>>()
    private bounds: Bounds
    private visible = false
    private destroyed = false
    readonly webContents = { isLoading: () => false, isDestroyed: () => false, send: () => undefined }

    constructor(options: Record<string, unknown>) {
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
    setAlwaysOnTop(): void {}
    focus(): void {}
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
      this.visible = true
    }

    showInactive(): void {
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
  get(key: string): string | undefined {
    return this.store.get(key)
  }
  set(key: string, value: string): void {
    this.store.set(key, value)
  }
}

function cardState(settings: FakeSettings): { width: number } {
  const raw = settings.get('widget_state')
  return JSON.parse(raw ?? '{}') as { width: number }
}

beforeEach(() => {
  hoisted.instances.length = 0
})

describe('WidgetWindowController 形态切换', () => {
  it('切回浮标后卡片 width 不被浮标尺寸污染（switching 守卫 + form 判定）', () => {
    const settings = new FakeSettings()
    const controller = new WidgetWindowController(settings as unknown as SettingRepository)

    // 进入卡片态并设置卡片宽度 400
    controller.setForm('card')
    controller.applyState({ width: 400 })
    expect(cardState(settings).width).toBe(400)

    // 切回浮标：setBounds 同步触发 resize，守卫应阻止把 56 写回卡片宽度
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
