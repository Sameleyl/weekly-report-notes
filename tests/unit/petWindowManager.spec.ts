import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp' },
  screen: {
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
    getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }],
    on: () => undefined,
    removeListener: () => undefined
  }
}))

import type { SettingRepository } from '../../src/main/repositories/settingRepository'
import type { PetInstanceState } from '../../src/shared/types'
import { PetStateStore } from '../../src/main/pet/PetStateStore'
import { PetWindowManager } from '../../src/main/pet/PetWindowManager'
import type { PetWindowController } from '../../src/main/pet/PetWindowController'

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

function fakeController(instance: PetInstanceState) {
  let position = { ...instance.position }
  const controller = {
    instanceId: instance.id,
    setIgnoreMouse: vi.fn(() => true),
    handleDrag: vi.fn(() => ({ ...position })),
    getPosition: () => ({ ...position }),
    setBounds: (next: { x: number; y: number }) => {
      position = { ...next }
      return { ...position }
    },
    applyPosition: (next: { x: number; y: number }) => {
      position = { ...next }
      return { ...position }
    },
    showInactive: vi.fn(),
    hide: vi.fn(),
    destroy: vi.fn(),
    isVisible: () => true,
    isDestroyed: () => false,
    getSize: () => instance.size,
    getInstanceId: () => instance.id,
    hook: undefined as unknown
  }
  return controller
}

describe('PetWindowManager.init 可见区修正', () => {
  it('旧浮标坐标超出屏幕时按当前尺寸回退到可见区并持久化', () => {
    const settings = new FakeSettings()
    settings.set(
      'pet_subsystem_state',
      JSON.stringify({
        version: 1,
        activePackId: 'default-fish',
        bubbleMode: 'always',
        migratedFromWidgetState: true,
        instances: [
          {
            id: 'pet-1',
            packId: 'default-fish',
            position: { x: 1850, y: 1020 },
            size: 462,
            displayId: null,
            visible: true
          }
        ]
      })
    )
    const store = new PetStateStore(settings as unknown as SettingRepository, {
      defaultPosition: () => ({ x: 800, y: 24 }),
      defaultSize: 462
    })
    const created: Array<PetInstanceState> = []
    const manager = new PetWindowManager({
      store,
      broadcast: vi.fn(),
      createController: (instance) => {
        created.push({ ...instance, position: { ...instance.position } })
        return fakeController(instance) as unknown as PetWindowController
      }
    })
    manager.init()
    expect(created).toHaveLength(1)
    // 主屏 1920x1080 内按 462 尺寸回退到右上内缩点
    expect(created[0].position).toEqual({ x: 1920 - 462 - 24, y: 24 })
    const saved = JSON.parse(settings.get('pet_subsystem_state') as string)
    expect(saved.instances[0].position).toEqual({ x: 1920 - 462 - 24, y: 24 })
    manager.dispose()
  })

  it('新增宠物上限 3 只', () => {
    const settings = new FakeSettings()
    const store = new PetStateStore(settings as unknown as SettingRepository, {
      defaultPosition: () => ({ x: 800, y: 24 }),
      defaultSize: 462
    })
    const manager = new PetWindowManager({
      store,
      broadcast: vi.fn(),
      createController: (instance) => fakeController(instance) as unknown as PetWindowController
    })
    manager.init()
    expect(manager.addInstance().accepted).toBe(true)
    expect(manager.addInstance().accepted).toBe(true)
    expect(manager.addInstance().accepted).toBe(false)
    expect(manager.listInstanceIds()).toHaveLength(3)
    manager.dispose()
  })

  it('removeInstance 移除多余实例并至少保留 1 只', () => {
    const settings = new FakeSettings()
    const store = new PetStateStore(settings as unknown as SettingRepository, {
      defaultPosition: () => ({ x: 800, y: 24 }),
      defaultSize: 462
    })
    const broadcast = vi.fn()
    const manager = new PetWindowManager({
      store,
      broadcast,
      createController: (instance) => fakeController(instance) as unknown as PetWindowController
    })
    manager.init()
    expect(manager.removeInstance('pet-1')).toBe(false)
    expect(manager.addInstance().accepted).toBe(true)
    expect(manager.getSnapshot('pet-1').canRemovePet).toBe(true)
    expect(manager.removeInstance('pet-2')).toBe(true)
    expect(manager.listInstanceIds()).toEqual(['pet-1'])
    expect(manager.removeInstance('pet-1')).toBe(false)
    const saved = JSON.parse(settings.get('pet_subsystem_state') as string)
    expect(saved.instances).toHaveLength(1)
    manager.dispose()
  })
})
