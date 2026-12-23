import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp' },
  screen: {
    getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } })
  }
}))

import type { SettingRepository } from '../../src/main/repositories/settingRepository'
import { PetStateStore } from '../../src/main/pet/PetStateStore'
import { PET_LEGACY_PET_STATE_KEY, PET_SUBSYSTEM_STATE_KEY, WIDGET_STATE_KEY } from '../../src/shared/pet'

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

function createStore(settings: FakeSettings): PetStateStore {
  return new PetStateStore(settings as unknown as SettingRepository, {
    defaultPosition: () => ({ x: 800, y: 24 }),
    defaultSize: 96
  })
}

describe('PetStateStore', () => {
  it('无旧配置时返回默认状态并写入新 key', () => {
    const settings = new FakeSettings()
    const store = createStore(settings)
    const state = store.load()
    expect(state.version).toBe(1)
    expect(state.activePackId).toBe('default-fish')
    expect(state.bubbleMode).toBe('always')
    expect(state.instances).toHaveLength(1)
    expect(state.instances[0].id).toBe('pet-1')
    expect(state.instances[0].position).toEqual({ x: 800, y: 24 })
    expect(state.instances[0].visible).toBe(true)
    expect(state.migratedFromWidgetState).toBe(false)
    expect(settings.get(PET_SUBSYSTEM_STATE_KEY)).not.toBeNull()
    expect(settings.get(PET_LEGACY_PET_STATE_KEY)).toBeNull()
  })

  it('旧配置迁移：读取位置与显隐，删除 widget_pet_state，保留 widget_state', () => {
    const settings = new FakeSettings()
    settings.set(PET_LEGACY_PET_STATE_KEY, JSON.stringify({ x: 120, y: 80 }))
    settings.set(WIDGET_STATE_KEY, JSON.stringify({ x: 10, y: 20, width: 320, visible: false }))
    const store = createStore(settings)
    const state = store.load()
    expect(state.instances[0].position).toEqual({ x: 120, y: 80 })
    expect(state.instances[0].visible).toBe(false)
    expect(state.migratedFromWidgetState).toBe(true)
    expect(settings.get(PET_LEGACY_PET_STATE_KEY)).toBeNull()
    expect(settings.get(WIDGET_STATE_KEY)).not.toBeNull()
    expect(JSON.parse(settings.get(WIDGET_STATE_KEY) as string).x).toBe(10)
  })

  it('新 key 已存在时再次 load 不重复迁移、不删除旧 key', () => {
    const settings = new FakeSettings()
    const store = createStore(settings)
    const first = store.load()
    // 模拟新 key 已存在后又出现旧 key：不应再次迁移
    settings.set(PET_LEGACY_PET_STATE_KEY, JSON.stringify({ x: 999, y: 999 }))
    const second = createStore(settings).load()
    expect(second.instances[0].position).toEqual(first.instances[0].position)
    expect(settings.get(PET_LEGACY_PET_STATE_KEY)).not.toBeNull()
  })

  it('损坏 JSON 回退默认且不抛异常', () => {
    const settings = new FakeSettings()
    settings.set(PET_SUBSYSTEM_STATE_KEY, '{not-json')
    const store = createStore(settings)
    expect(() => store.load()).not.toThrow()
    const state = store.load()
    expect(state.instances).toHaveLength(1)
    expect(state.instances[0].position).toEqual({ x: 800, y: 24 })
    expect(state.bubbleMode).toBe('always')
  })

  it('实例超过 3 截断，非法字段回退默认并补足到 1', () => {
    const settings = new FakeSettings()
    settings.set(
      PET_SUBSYSTEM_STATE_KEY,
      JSON.stringify({
        version: 1,
        activePackId: 'default-fish',
        bubbleMode: 'bad',
        migratedFromWidgetState: true,
        instances: [
          { id: 'a', packId: '', position: { x: 'x', y: 2 }, size: -1, displayId: 'x', visible: 'no' },
          { id: 'b' },
          { id: 'c' },
          { id: 'd' }
        ]
      })
    )
    const state = createStore(settings).load()
    expect(state.instances).toHaveLength(3)
    expect(state.bubbleMode).toBe('always')
    expect(state.instances[0].packId).toBe('default-fish')
    expect(state.instances[0].size).toBe(96)
    expect(state.instances[0].visible).toBe(true)
    expect(state.instances[0].displayId).toBeNull()
  })

  it('save 写新 key，getState/getInstance 可读回', () => {
    const settings = new FakeSettings()
    const store = createStore(settings)
    const state = store.load()
    state.instances[0].position = { x: 300, y: 400 }
    store.save(state)
    expect(JSON.parse(settings.get(PET_SUBSYSTEM_STATE_KEY) as string).instances[0].position).toEqual({
      x: 300,
      y: 400
    })
    expect(store.getInstance('pet-1')?.position).toEqual({ x: 300, y: 400 })
    expect(store.getInstance('missing')).toBeNull()
  })
})
