import { describe, expect, it } from 'vitest'
import {
  clampToWorkArea,
  PET_PHYSICS_DEFAULTS,
  resolveVisiblePosition,
  step,
  type WorkArea
} from '../../src/main/pet/physics'

const primary: WorkArea = { x: 0, y: 0, width: 1920, height: 1080 }
const secondary: WorkArea = { x: 1920, y: 0, width: 1920, height: 1080 }

describe('PetPhysics visible position', () => {
  it('可见区内沿用原坐标', () => {
    expect(resolveVisiblePosition({ x: 100, y: 120 }, [primary], primary, 96)).toEqual({ x: 100, y: 120 })
  })

  it('越界坐标回退主屏右上内缩点', () => {
    const fallback = resolveVisiblePosition({ x: 5000, y: 5000 }, [primary], primary, 96)
    expect(fallback).toEqual({ x: 1920 - 96 - 24, y: 24 })
  })

  it('无历史坐标回退主屏默认点', () => {
    expect(resolveVisiblePosition(null, [primary], primary, 96)).toEqual({ x: 1920 - 96 - 24, y: 24 })
  })

  it('显示器断开后回退到仍在的屏幕', () => {
    const displays = [primary]
    expect(resolveVisiblePosition({ x: 2000, y: 100 }, displays, primary, 96)).toEqual({
      x: 1920 - 96 - 24,
      y: 24
    })
  })

  it('clampToWorkArea 夹取到可用区', () => {
    expect(clampToWorkArea({ x: -100, y: 5000 }, primary, 96)).toEqual({ x: 0, y: 1080 - 96 })
  })
})

describe('PetPhysics step（dsh-pet 默认参数回填）', () => {
  it('默认参数与 dsh-pet 一致', () => {
    expect(PET_PHYSICS_DEFAULTS.gravity).toBe(1400)
    expect(PET_PHYSICS_DEFAULTS.restitution).toBe(0.78)
    expect(PET_PHYSICS_DEFAULTS.groundFriction).toBe(2.5)
    expect(PET_PHYSICS_DEFAULTS.maxSpeed).toBe(3600)
    expect(PET_PHYSICS_DEFAULTS.ceilingBounce).toBe(true)
    expect(PET_PHYSICS_DEFAULTS.maxDt).toBe(0.05)
  })

  it('甩抛后始终停留在 workArea 内并发生反弹', () => {
    let state = { x: 100, y: 100, vx: 5000, vy: 0, size: 96 }
    for (let i = 0; i < 120; i += 1) {
      state = step(state, 0.016, [primary])
      expect(state.x).toBeGreaterThanOrEqual(primary.x)
      expect(state.x + state.size).toBeLessThanOrEqual(primary.x + primary.width)
      expect(state.y).toBeGreaterThanOrEqual(primary.y)
      expect(state.y + state.size).toBeLessThanOrEqual(primary.y + primary.height)
    }
    // 高速撞右边界后速度反向，大小按恢复系数衰减
    const bounced = step({ x: 1920 - 96 - 1, y: 100, vx: 2000, vy: 0, size: 96 }, 0.016, [primary])
    expect(bounced.x).toBe(1920 - 96)
    expect(bounced.vx).toBeCloseTo(-2000 * PET_PHYSICS_DEFAULTS.restitution, 5)
  })

  it('受重力下落到屏幕底部并静止在边界内', () => {
    let state = { x: 100, y: 100, vx: 100, vy: 0, size: 96 }
    for (let i = 0; i < 1000; i += 1) {
      state = step(state, 0.016, [primary])
    }
    expect(state.y).toBe(1080 - 96)
    expect(state.vx).toBe(0)
    expect(Math.abs(state.vy)).toBeLessThanOrEqual(PET_PHYSICS_DEFAULTS.restNormal)
  })

  it('相邻显示器可跨屏', () => {
    let state = { x: 1920 - 50, y: 100, vx: 3000, vy: 0, size: 96 }
    for (let i = 0; i < 5; i += 1) {
      state = step(state, 0.016, [primary, secondary])
    }
    expect(state.x).toBeGreaterThan(1920)
  })

  it('贴地小速度在切向摩擦下归零', () => {
    const state = { x: 100, y: 1080 - 96, vx: 10, vy: 0, size: 96 }
    const next = step(state, 0.016, [primary])
    expect(next.vx).toBe(0)
    expect(next.vy).toBe(0)
  })

  it('NaN/Infinity 输入返回安全值并归零速度', () => {
    const next = step(
      { x: Number.NaN, y: Number.POSITIVE_INFINITY, vx: Number.NaN, vy: Number.POSITIVE_INFINITY, size: 96 },
      0.016,
      [primary]
    )
    expect(Number.isFinite(next.x)).toBe(true)
    expect(Number.isFinite(next.y)).toBe(true)
    expect(next.x).toBeGreaterThanOrEqual(0)
    expect(next.y).toBeGreaterThanOrEqual(0)
    expect(next.vx).toBe(0)
    expect(next.vy).toBe(0)
  })
})
