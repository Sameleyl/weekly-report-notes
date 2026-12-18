import { describe, expect, it, vi } from 'vitest'
import { createPetPointerTracker, hasOpenTodos, resolvePetVisual } from '../../src/shared/petView'

describe('hasOpenTodos', () => {
  it('存在未完成待办时点亮', () => {
    expect(hasOpenTodos([{ status: 'open' }])).toBe(true)
    expect(hasOpenTodos([{ status: 'done' }, { status: 'open' }])).toBe(true)
  })

  it('全部完成或为空时置灰', () => {
    expect(hasOpenTodos([{ status: 'done' }])).toBe(false)
    expect(hasOpenTodos([])).toBe(false)
    expect(hasOpenTodos(null)).toBe(false)
  })
})

describe('resolvePetVisual', () => {
  it('有未完成待办时返回 active 与状态文案', () => {
    expect(resolvePetVisual(true)).toEqual({ variant: 'active', statusText: '有未完成待办' })
  })

  it('没有未完成待办时返回 idle 与状态文案', () => {
    expect(resolvePetVisual(false)).toEqual({ variant: 'idle', statusText: '没有未完成待办' })
  })
})

describe('createPetPointerTracker', () => {
  const petSize = 56

  it('未超阈值抬起视为单击', () => {
    const click = vi.fn()
    const move = vi.fn()
    const tracker = createPetPointerTracker({ petSize, click, move })

    tracker.down({ screenX: 100, screenY: 100 })
    tracker.move({ screenX: 102, screenY: 101 })
    const dragged = tracker.up()

    expect(dragged).toBe(false)
    expect(click).toHaveBeenCalledTimes(1)
    expect(move).not.toHaveBeenCalled()
  })

  it('超过阈值后按浮标中心移动，且抬起不再触发单击', () => {
    const click = vi.fn()
    const move = vi.fn()
    const tracker = createPetPointerTracker({ petSize, click, move })

    tracker.down({ screenX: 100, screenY: 100 })
    tracker.move({ screenX: 110, screenY: 100 })
    const dragged = tracker.up()

    expect(dragged).toBe(true)
    expect(move).toHaveBeenCalledWith({ x: 110 - petSize / 2, y: 100 - petSize / 2 })
    expect(tracker.lastPosition()).toEqual({ x: 110 - petSize / 2, y: 100 - petSize / 2 })
    expect(click).not.toHaveBeenCalled()
  })
})
