import { describe, expect, it } from 'vitest'
import { PET_COOLDOWN_MS, PET_PRIORITY, PetStateMachine } from '../../src/main/pet/director/PetStateMachine'

describe('PetStateMachine', () => {
  it('deriveBaseState：有未完成待办为 focus，否则 idle', () => {
    const sm = new PetStateMachine()
    expect(sm.deriveBaseState({ hasOpen: true })).toBe('focus')
    expect(sm.deriveBaseState({ hasOpen: false })).toBe('idle')
  })

  it('互斥单槽：低优先级不可覆盖高优先级，同等/更高可覆盖', () => {
    const sm = new PetStateMachine()
    expect(sm.acquire('celebrate', PET_PRIORITY.feedback)).toBe(true)
    expect(sm.acquire('focus', PET_PRIORITY.todoChange)).toBe(false)
    expect(sm.current()).toBe('celebrate')
    expect(sm.acquire('focus', PET_PRIORITY.todoChange, { force: true })).toBe(true)
    expect(sm.current()).toBe('focus')
  })

  it('提醒锁定期间拒绝低优先级（即使 force），release 后恢复', () => {
    const sm = new PetStateMachine()
    expect(sm.acquire('alert', PET_PRIORITY.reminder, { lock: true })).toBe(true)
    expect(sm.isLocked()).toBe(true)
    expect(sm.acquire('focus', PET_PRIORITY.todoChange)).toBe(false)
    expect(sm.acquire('celebrate', PET_PRIORITY.feedback, { force: true })).toBe(false)
    expect(sm.current()).toBe('alert')
    expect(sm.release('celebrate')).toBe(false)
    expect(sm.release('alert')).toBe(true)
    expect(sm.current()).toBe('idle')
    expect(sm.isLocked()).toBe(false)
  })

  it('celebrate 结束后可回到常规态', () => {
    const sm = new PetStateMachine()
    sm.acquire('celebrate', PET_PRIORITY.feedback, { force: true })
    expect(sm.release('celebrate')).toBe(true)
    expect(sm.acquire('idle', PET_PRIORITY.todoChange)).toBe(true)
    expect(sm.current()).toBe('idle')
  })

  it('冷却期内拒绝同类型气泡', () => {
    const sm = new PetStateMachine()
    expect(sm.canEmit('todo-completed', 1000)).toBe(true)
    expect(sm.canEmit('todo-completed', 1000 + PET_COOLDOWN_MS.feedback - 1)).toBe(false)
    expect(sm.canEmit('todo-completed', 1000 + PET_COOLDOWN_MS.feedback)).toBe(true)
    // 不同类型互不影响
    expect(sm.canEmit('todo-added', 1000)).toBe(true)
  })

  it('tryAcquireLower 在锁定/低优先级时拒绝', () => {
    const sm = new PetStateMachine()
    sm.acquire('alert', PET_PRIORITY.reminder, { lock: true })
    expect(sm.tryAcquireLower('idle', PET_PRIORITY.idleRandom)).toBe(false)
    sm.release('alert')
    expect(sm.tryAcquireLower('idle', PET_PRIORITY.idleRandom)).toBe(true)
    expect(sm.current()).toBe('idle')
  })
})
