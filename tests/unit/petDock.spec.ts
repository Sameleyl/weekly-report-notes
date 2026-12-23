import { beforeEach, describe, expect, it, vi } from 'vitest'

type Area = { x: number; y: number; width: number; height: number }

const env = vi.hoisted(() => ({
  areas: [] as Array<{ x: number; y: number; width: number; height: number }>,
  listeners: new Map<string, () => void>()
}))

vi.mock('electron', () => {
  class BrowserWindow {
    private bounds: { x: number; y: number }
    webContents = {}
    constructor(options: { x: number; y: number }) {
      this.bounds = { x: options.x, y: options.y }
    }
    setMenu(): void {}
    setAlwaysOnTop(): void {}
    setIgnoreMouseEvents(): void {}
    on(): void {}
    loadFile(): Promise<void> {
      return Promise.resolve()
    }
    showInactive(): void {}
    hide(): void {}
    destroy(): void {}
    isDestroyed(): boolean {
      return false
    }
    isVisible(): boolean {
      return true
    }
    getPosition(): [number, number] {
      return [this.bounds.x, this.bounds.y]
    }
    setBounds(next: { x: number; y: number }): void {
      this.bounds = { x: next.x, y: next.y }
    }
  }
  const contains = (area: Area, point: { x: number; y: number }): boolean =>
    point.x >= area.x && point.x < area.x + area.width && point.y >= area.y && point.y < area.y + area.height
  return {
    app: { getPath: () => '/tmp' },
    BrowserWindow,
    screen: {
      getPrimaryDisplay: () => ({ workArea: env.areas[0] }),
      getAllDisplays: () => env.areas.map((workArea) => ({ workArea })),
      getDisplayNearestPoint: (point: { x: number; y: number }) => ({
        workArea: env.areas.find((area) => contains(area, point)) ?? env.areas[0]
      }),
      on: (event: string, listener: () => void) => env.listeners.set(event, listener),
      removeListener: () => undefined
    }
  }
})

import type { SettingRepository } from '../../src/main/repositories/settingRepository'
import { PetStateStore } from '../../src/main/pet/PetStateStore'
import { PetWindowManager } from '../../src/main/pet/PetWindowManager'
import {
  PET_DOCK_HIDDEN_RATIO,
  PET_DOCK_SNAP_DISTANCE,
  dockOffset,
  dockedPosition,
  peekPose,
  petBodyRect,
  resolveDockEdge
} from '../../src/shared/petDock'

const SIZE = 462
const PRIMARY: Area = { x: 0, y: 0, width: 1920, height: 1040 }
const SECOND: Area = { x: 1920, y: 0, width: 1920, height: 1040 }

class FakeSettings {
  store = new Map<string, string>()
  get(key: string): string | null {
    return this.store.get(key) ?? null
  }
  set(key: string, value: string): void {
    this.store.set(key, value)
  }
  delete(key: string): number {
    return this.store.delete(key) ? 1 : 0
  }
}

function createManager(settings = new FakeSettings(), position = { x: 800, y: 300 }) {
  const broadcast = vi.fn()
  const store = new PetStateStore(settings as unknown as SettingRepository, {
    defaultPosition: () => position,
    defaultSize: SIZE
  })
  const manager = new PetWindowManager({ store, broadcast })
  manager.init()
  return { manager, settings, broadcast }
}

/** 从人物中心抓起，拖到指定屏幕坐标后松手；返回松手前最后一次拖拽结果。 */
function dragTo(manager: PetWindowManager, from: { x: number; y: number }, to: { x: number; y: number }) {
  manager.handleDrag('pet-1', { phase: 'start', screenX: from.x, screenY: from.y })
  const moving = manager.handleDrag('pet-1', { phase: 'move', screenX: to.x, screenY: to.y })
  // 停顿后再松手，速度为 0，不触发甩抛
  vi.advanceTimersByTime(1000)
  manager.handleDrag('pet-1', { phase: 'move', screenX: to.x, screenY: to.y })
  manager.handleDrag('pet-1', { phase: 'end', screenX: to.x, screenY: to.y })
  return moving
}

beforeEach(() => {
  vi.useFakeTimers()
  env.areas = [PRIMARY]
  env.listeners.clear()
})

describe('petDock 纯函数', () => {
  const body = petBodyRect(null, SIZE)

  it('人物范围：默认包按尺寸缩放，alphaMask 包按整个窗口处理', () => {
    expect(body).toEqual({ x: 144, y: 137, width: 173, height: 206 })
    expect(petBodyRect({ size: SIZE, hitRegion: { x: 100, y: 50, width: 200, height: 300 } }, SIZE / 2)).toEqual({
      x: 50,
      y: 25,
      width: 100,
      height: 150
    })
    expect(petBodyRect({ size: SIZE, hitRegion: { alphaMask: 'mask.png' } }, SIZE)).toEqual({
      x: 0,
      y: 0,
      width: SIZE,
      height: SIZE
    })
  })

  it('探出时身体刚好挨着窗口边，收起时按比例藏到窗口外', () => {
    expect(body.x + dockOffset('left', body, SIZE).x).toBe(0)
    expect(body.x + body.width + dockOffset('right', body, SIZE).x).toBe(SIZE)
    expect(body.y + body.height + dockOffset('bottom', body, SIZE).y).toBe(SIZE)
    const visible = SIZE - (body.x + dockOffset('right', body, SIZE, true).x)
    expect(visible / body.width).toBeCloseTo(1 - PET_DOCK_HIDDEN_RATIO.right, 1)
  })

  it('离边缘在吸附距离内才贴边；靠近两条边时取更近的', () => {
    const flush = dockOffset('right', body, SIZE).x
    expect(resolveDockEdge({ x: flush - PET_DOCK_SNAP_DISTANCE, y: 0 }, body, SIZE)).toBe('right')
    expect(resolveDockEdge({ x: flush - PET_DOCK_SNAP_DISTANCE - 1, y: 0 }, body, SIZE)).toBeNull()
    expect(resolveDockEdge({ x: 0, y: 0 }, body, SIZE)).toBeNull()
    const down = dockOffset('bottom', body, SIZE).y
    expect(resolveDockEdge({ x: flush - 40, y: down }, body, SIZE)).toBe('bottom')
    expect(resolveDockEdge({ x: flush, y: down - 40 }, body, SIZE)).toBe('right')
  })

  it('贴边窗口始终完整留在可用区内', () => {
    expect(dockedPosition('left', { x: 700, y: 5000 }, SECOND, SIZE)).toEqual({ x: 1920, y: 1040 - SIZE })
    expect(dockedPosition('right', { x: 700, y: 100 }, PRIMARY, SIZE)).toEqual({ x: 1920 - SIZE, y: 100 })
    expect(dockedPosition('bottom', { x: 700, y: 100 }, PRIMARY, SIZE)).toEqual({ x: 700, y: 1040 - SIZE })
  })

  describe('扒边探头', () => {
    const manifest = { size: SIZE, peek: { head: { x: 224, y: 212, radius: 60 }, hand: 'assets/peek-hand.svg' } }

    it('宠物包没有探头素材时返回 null', () => {
      expect(peekPose('right', { size: SIZE }, SIZE)).toBeNull()
      expect(peekPose('right', null, SIZE)).toBeNull()
    })

    it('头朝屏幕内歪，露出一半以上但不完整露出；左右对称', () => {
      const right = peekPose('right', manifest, SIZE)!
      const left = peekPose('left', manifest, SIZE)!
      expect(right.rotate).toBeLessThan(0)
      expect(left.rotate).toBe(-right.rotate)
      expect(left.head.x).toBeCloseTo(SIZE - right.head.x)
      expect(right.head.y).toBe(212)
      expect(SIZE - right.head.x).toBeGreaterThan(0)
      expect(SIZE - right.head.x).toBeLessThan(right.head.radius)
      const bottom = peekPose('bottom', manifest, SIZE)!
      expect(bottom.rotate).toBeCloseTo(0)
      expect(bottom.head.x).toBe(224)
      expect(SIZE - bottom.head.y).toBeLessThan(bottom.head.radius)
    })

    it('两只手扒在对应边上，分在头的两侧，并完整落在窗口范围内', () => {
      for (const edge of ['left', 'right', 'bottom'] as const) {
        const pose = peekPose(edge, manifest, SIZE)!
        const along = pose.hands.map((hand) => (edge === 'bottom' ? hand.x - pose.head.x : hand.y - pose.head.y))
        expect(along[0]).toBeLessThan(0)
        expect(along[1]).toBeGreaterThan(0)
        for (const hand of pose.hands) {
          expect(edge === 'bottom' ? hand.y : hand.x).toBe(edge === 'left' ? 0 : SIZE)
          const center = edge === 'bottom' ? hand.x : hand.y
          expect(center - pose.handWidth / 2).toBeGreaterThan(0)
          expect(center + pose.handWidth / 2).toBeLessThan(SIZE)
        }
      }
    })

    it('往回躲的位移旋转后正好指向屏幕外，且不会整个躲没', () => {
      const outward = { left: [-1, 0], right: [1, 0], bottom: [0, 1] } as const
      for (const edge of ['left', 'right', 'bottom'] as const) {
        const pose = peekPose(edge, manifest, SIZE)!
        const angle = (pose.rotate * Math.PI) / 180
        const x = pose.duck.x * Math.cos(angle) - pose.duck.y * Math.sin(angle)
        const y = pose.duck.x * Math.sin(angle) + pose.duck.y * Math.cos(angle)
        const distance = Math.hypot(x, y)
        expect(x / distance).toBeCloseTo(outward[edge][0])
        expect(y / distance).toBeCloseTo(outward[edge][1])
        expect(distance).toBeLessThan(pose.head.radius)
      }
    })

    it('按窗口尺寸等比缩放', () => {
      const full = peekPose('right', manifest, SIZE)!
      const half = peekPose('right', manifest, SIZE / 2)!
      expect(half.head.x).toBeCloseTo(full.head.x / 2)
      expect(half.head.radius).toBe(30)
      expect(half.handWidth).toBeCloseTo(full.handWidth / 2)
    })
  })
})

describe('PetWindowManager 贴边', () => {
  // 默认位置 (800,300)：人物中心的屏幕坐标
  const center = { x: 800 + 230, y: 300 + 240 }

  it('拖到右边缘松手即贴边，人物跟着指针越过原来的窗口限制，并持久化', () => {
    const { manager, settings, broadcast } = createManager()
    const moving = dragTo(manager, center, { x: 1910, y: center.y })
    // 窗口停在可用区内，剩余位移全部交给人物
    expect(moving.x).toBe(1920 - SIZE)
    expect(moving.x + moving.offsetX).toBe(800 + (1910 - center.x))
    expect(manager.getSnapshot('pet-1').dock).toBe('right')
    expect(manager.getSnapshot('pet-1').position).toEqual({ x: 1920 - SIZE, y: 300 })
    const last = broadcast.mock.calls.at(-1)
    expect(last?.[0]).toBe('pet:state-changed')
    expect(last?.[1].state.dock).toBe('right')
    vi.advanceTimersByTime(500)
    expect(JSON.parse(settings.get('pet_subsystem_state') as string).instances[0].dock).toBe('right')
    manager.dispose()
  })

  it('拖到底边贴底；松手时即使有速度也不会被甩走', () => {
    const { manager } = createManager()
    manager.handleDrag('pet-1', { phase: 'start', screenX: center.x, screenY: center.y })
    vi.advanceTimersByTime(16)
    manager.handleDrag('pet-1', { phase: 'move', screenX: center.x, screenY: 900 })
    vi.advanceTimersByTime(16)
    manager.handleDrag('pet-1', { phase: 'move', screenX: center.x, screenY: 1030 })
    manager.handleDrag('pet-1', { phase: 'end', screenX: center.x, screenY: 1030 })
    vi.advanceTimersByTime(1000)
    expect(manager.getSnapshot('pet-1').dock).toBe('bottom')
    expect(manager.getSnapshot('pet-1').position).toEqual({ x: 800, y: 1040 - SIZE })
    manager.dispose()
  })

  it('在屏幕中间松手不贴边', () => {
    const { manager } = createManager()
    const moving = dragTo(manager, center, { x: center.x + 200, y: center.y })
    expect(moving).toMatchObject({ x: 1000, y: 300, offsetX: 0, offsetY: 0 })
    expect(manager.getSnapshot('pet-1').dock).toBeNull()
    manager.dispose()
  })

  it('贴边后只点击不会离开；往回拖才离开，且人物不跳动', () => {
    const { manager } = createManager()
    manager.dock('pet-1', 'right')
    const grab = { x: 1850, y: 540 }
    const start = manager.handleDrag('pet-1', { phase: 'start', screenX: grab.x, screenY: grab.y })
    manager.handleDrag('pet-1', { phase: 'end', screenX: grab.x, screenY: grab.y })
    expect(manager.getSnapshot('pet-1').dock).toBe('right')

    manager.handleDrag('pet-1', { phase: 'start', screenX: grab.x, screenY: grab.y })
    const moved = manager.handleDrag('pet-1', { phase: 'move', screenX: grab.x - 10, screenY: grab.y })
    expect(moved.x + moved.offsetX).toBe(start.x + start.offsetX - 10)
    expect(manager.getSnapshot('pet-1').dock).toBeNull()
    manager.handleDrag('pet-1', { phase: 'move', screenX: 1000, screenY: grab.y })
    vi.advanceTimersByTime(1000)
    manager.handleDrag('pet-1', { phase: 'end', screenX: 1000, screenY: grab.y })
    expect(manager.getSnapshot('pet-1').dock).toBeNull()
    manager.dispose()
  })

  it('重启后保持贴边；非法值忽略', () => {
    const first = createManager()
    first.manager.dock('pet-1', 'left')
    first.manager.dispose()
    const second = createManager(first.settings)
    expect(second.manager.getSnapshot('pet-1').dock).toBe('left')
    expect(second.manager.getSnapshot('pet-1').position.x).toBe(0)
    second.manager.dispose()

    const raw = JSON.parse(first.settings.get('pet_subsystem_state') as string)
    raw.instances[0].dock = 'top'
    first.settings.set('pet_subsystem_state', JSON.stringify(raw))
    const third = createManager(first.settings)
    expect(third.manager.getSnapshot('pet-1').dock).toBeNull()
    third.manager.dispose()
  })

  it('副屏断开后贴到剩余屏幕的同一条边', () => {
    env.areas = [PRIMARY, SECOND]
    const { manager } = createManager(new FakeSettings(), { x: 2500, y: 300 })
    manager.dock('pet-1', 'right')
    expect(manager.getSnapshot('pet-1').position.x).toBe(1920 * 2 - SIZE)
    env.areas = [PRIMARY]
    env.listeners.get('display-removed')?.()
    expect(manager.getSnapshot('pet-1').dock).toBe('right')
    expect(manager.getSnapshot('pet-1').position).toEqual({ x: 1920 - SIZE, y: 300 })
    manager.dispose()
  })
})
