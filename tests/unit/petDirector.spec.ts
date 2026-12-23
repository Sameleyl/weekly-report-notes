import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError, ERROR_CODES } from '../../src/shared/errors'
import type {
  PetBubbleMode,
  PetInstanceViewDTO,
  PetStateChangedPayload,
  ReminderPayloadDTO,
  TodoDTO
} from '../../src/shared/types'
import { PetDirector } from '../../src/main/pet/director/PetDirector'
import type { PetWindowManager } from '../../src/main/pet/PetWindowManager'

function todo(id: string, content = id, todoDate = '2026-12-23'): TodoDTO {
  return {
    id,
    content,
    status: 'open',
    todoDate,
    createdAt: 1,
    updatedAt: 1,
    completedAt: null
  }
}

class FakeManager {
  ids = ['pet-1']
  bubbleMode: PetBubbleMode = 'always'
  broadcasts: PetStateChangedPayload[] = []
  hidden: string[] = []
  addResult = { accepted: true, instanceId: 'pet-2' }

  listInstanceIds(): string[] {
    return [...this.ids]
  }

  getSnapshot(instanceId: string): PetInstanceViewDTO {
    return {
      instanceId,
      packId: 'default-fish',
      visible: true,
      size: 96,
      position: { x: 0, y: 0 },
      semanticState: 'idle',
      animationKey: 'idle',
      bubble: null,
      checklist: null,
      canAddPet: true,
      canRemovePet: false,
      dock: null
    }
  }

  broadcastState(instanceId: string, state: PetInstanceViewDTO): void {
    this.broadcasts.push({ instanceId, state })
  }

  getBubbleMode(): PetBubbleMode {
    return this.bubbleMode
  }

  hide(instanceId: string): boolean {
    this.hidden.push(instanceId)
    return true
  }

  docks: Array<string | null> = []

  dock(_instanceId: string, edge: string | null): boolean {
    this.docks.push(edge)
    return true
  }

  addInstance(): { accepted: boolean; instanceId?: string } {
    return this.addResult
  }

  removeInstance(instanceId: string): boolean {
    if (this.ids.length <= 1) return false
    if (!this.ids.includes(instanceId)) return false
    this.ids = this.ids.filter((id) => id !== instanceId)
    return true
  }

  lastState(): PetInstanceViewDTO | null {
    return this.broadcasts.length ? this.broadcasts[this.broadcasts.length - 1].state : null
  }
}

function createHarness() {
  const manager = new FakeManager()
  let open: TodoDTO[] = []
  let overdue: TodoDTO[] = []
  const statusCalls: Array<{ id: string; completed: boolean }> = []
  let failStatus = false
  let quitCalls = 0
  const director = new PetDirector({
    signals: {
      listOpen: () => [...open],
      listOpenBefore: () => [...overdue]
    },
    business: {
      setTodoStatus: (id, completed) => {
        statusCalls.push({ id, completed })
        if (failStatus) throw new AppError(ERROR_CODES.NOT_FOUND_001)
        return todo(id)
      },
      listOpen: () => [...open]
    },
    manager: manager as unknown as PetWindowManager,
    quit: () => {
      quitCalls += 1
    }
  })
  return {
    director,
    manager,
    statusCalls,
    setOpen: (items: TodoDTO[]) => {
      open = items
    },
    setOverdue: (items: TodoDTO[]) => {
      overdue = items
    },
    setFailStatus: (value: boolean) => {
      failStatus = value
    },
    quitCalls: () => quitCalls
  }
}

const reminderPayload: ReminderPayloadDTO = {
  date: '2026-12-23',
  todayNew: [todo('a')],
  openItems: [todo('a')],
  isNonWorkday: false
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-23T09:00:00'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PetDirector 提醒锁定与恢复', () => {
  it('提醒期间语义为 alert 且不被待办变化覆盖，结束后恢复', () => {
    const h = createHarness()
    h.setOpen([todo('a')])
    h.director.init()
    expect(h.manager.lastState()?.semanticState).toBe('focus')

    h.director.onReminder(reminderPayload)
    const alertState = h.manager.lastState()
    expect(alertState?.semanticState).toBe('alert')
    expect(alertState?.bubble?.type).toBe('reminder')
    expect(alertState?.bubble?.priority).toBe(100)

    const countBefore = h.manager.broadcasts.length
    h.setOpen([todo('a'), todo('b')])
    h.director.onTodoChanged({ reason: 'create', todoId: 'b' })
    expect(h.manager.broadcasts.length).toBe(countBefore)
    expect(h.manager.lastState()?.semanticState).toBe('alert')

    vi.advanceTimersByTime(8000)
    const restored = h.manager.lastState()
    expect(restored?.semanticState).toBe('focus')
    expect(restored?.bubble).toBeNull()
  })
})

describe('PetDirector 反馈与庆祝', () => {
  it('完成任一待办即进入庆祝，庆祝结束后回到 focus；新增待办打断庆祝', () => {
    const h = createHarness()
    h.setOpen([todo('a'), todo('b')])
    h.director.init()

    h.setOpen([todo('b')])
    h.director.onTodoChanged({ reason: 'status', todoId: 'a' })
    expect(h.manager.lastState()?.semanticState).toBe('celebrate')
    expect(h.manager.lastState()?.bubble?.type).toBe('todo-completed')

    // 庆祝定时结束仍有未完成待办 → 回到 focus
    vi.advanceTimersByTime(6001)
    expect(h.manager.lastState()?.semanticState).toBe('focus')

    vi.advanceTimersByTime(3001)
    h.setOpen([])
    h.director.onTodoChanged({ reason: 'status', todoId: 'b' })
    expect(h.manager.lastState()?.semanticState).toBe('celebrate')

    h.setOpen([todo('c')])
    h.director.onTodoChanged({ reason: 'create', todoId: 'c' })
    expect(h.manager.lastState()?.semanticState).toBe('focus')
    expect(h.manager.lastState()?.bubble?.type).toBe('todo-added')

    // 庆祝定时器已被打断清除，推进时间不再改变状态
    vi.advanceTimersByTime(6000)
    expect(h.manager.lastState()?.semanticState).toBe('focus')
  })

  it('celebrate 动作时长结束后回到 idle', () => {
    const h = createHarness()
    h.setOpen([todo('a')])
    h.director.init()
    h.setOpen([])
    h.director.onTodoChanged({ reason: 'status', todoId: 'a' })
    expect(h.manager.lastState()?.semanticState).toBe('celebrate')
    vi.advanceTimersByTime(6000)
    expect(h.manager.lastState()?.semanticState).toBe('idle')
  })
})

describe('PetDirector handleIntent', () => {
  it('left-click 生成最多 5 条 open 清单（按 todoDate 升序）', () => {
    const h = createHarness()
    const items = [
      todo('t1', '第六条', '2026-12-20'),
      todo('t2', '第一条', '2026-12-21'),
      todo('t3', '第二条', '2026-12-22'),
      todo('t4', '第三条', '2026-12-23'),
      todo('t5', '第四条', '2026-12-24'),
      todo('t6', '第五条', '2026-12-25')
    ]
    h.setOpen(items)
    h.director.init()
    const result = h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })
    expect(result).toEqual({ accepted: true })
    const checklist = h.manager.lastState()?.checklist
    expect(checklist).not.toBeNull()
    expect(checklist?.totalOpenCount).toBe(6)
    expect(checklist?.truncated).toBe(true)
    expect(checklist?.items).toHaveLength(5)
    expect(checklist?.items[0].id).toBe('t1')
    expect(checklist?.items[0].overdue).toBe(true)
    expect(checklist?.items[1].overdue).toBe(true)
    expect(checklist?.items[3].overdue).toBe(false)
  })

  it('无待办时 left-click 安全返回且清单为空', () => {
    const h = createHarness()
    h.setOpen([])
    h.director.init()
    const result = h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })
    expect(result).toEqual({ accepted: false })
    expect(h.manager.lastState()?.checklist).toBeNull()
  })

  it('已打开清单时再次 left-click 关闭（toggle）', () => {
    const h = createHarness()
    h.setOpen([todo('t1')])
    h.director.init()
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })).toEqual({ accepted: true })
    expect(h.manager.lastState()?.checklist?.items.map((item) => item.id)).toEqual(['t1'])
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })).toEqual({ accepted: true })
    expect(h.manager.lastState()?.checklist).toBeNull()
    // 再点一次重新打开
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })).toEqual({ accepted: true })
    expect(h.manager.lastState()?.checklist).not.toBeNull()
  })

  it('toggle-todo 调用业务端口，异常时返回 accepted:false', () => {
    const h = createHarness()
    h.director.init()
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'toggle-todo', todoId: 't1' })).toEqual({
      accepted: true
    })
    expect(h.statusCalls).toEqual([{ id: 't1', completed: true }])
    h.setFailStatus(true)
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'toggle-todo', todoId: 't1' })).toEqual({
      accepted: false
    })
  })

  it('menu-placeholder 无副作用；hide/add/quit 生效', () => {
    const h = createHarness()
    h.director.init()
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'menu-placeholder' })).toEqual({
      accepted: false
    })
    expect(h.manager.hidden).toHaveLength(0)
    expect(h.quitCalls()).toBe(0)

    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'menu-hide-pet' })).toEqual({ accepted: true })
    expect(h.manager.hidden).toEqual(['pet-1'])

    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'menu-add-pet' })).toEqual({ accepted: true })
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'menu-quit' })).toEqual({ accepted: true })
    expect(h.quitCalls()).toBe(1)
  })

  it('menu-remove-pet 仅多实例时生效，且至少保留一只', () => {
    const h = createHarness()
    h.director.init()
    // 仅 1 只时拒绝
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'menu-remove-pet' })).toEqual({ accepted: false })
    h.manager.ids = ['pet-1', 'pet-2']
    expect(h.director.handleIntent({ instanceId: 'pet-2', type: 'menu-remove-pet' })).toEqual({ accepted: true })
    expect(h.manager.ids).toEqual(['pet-1'])
  })

  it('dismiss-checklist 清除清单', () => {
    const h = createHarness()
    h.setOpen([todo('t1')])
    h.director.init()
    h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })
    expect(h.manager.lastState()?.checklist).not.toBeNull()
    expect(h.director.handleIntent({ instanceId: 'pet-1', type: 'dismiss-checklist' })).toEqual({
      accepted: true
    })
    expect(h.manager.lastState()?.checklist).toBeNull()
  })

  it('待办变化后已打开的清单自动刷新，完成项移除', () => {
    const h = createHarness()
    h.setOpen([todo('a'), todo('b')])
    h.director.init()
    h.director.handleIntent({ instanceId: 'pet-1', type: 'left-click' })
    expect(h.manager.lastState()?.checklist?.items.map((item) => item.id)).toEqual(['a', 'b'])

    h.setOpen([todo('b')])
    h.director.onTodoChanged({ reason: 'status', todoId: 'a' })
    expect(h.manager.lastState()?.checklist?.items.map((item) => item.id)).toEqual(['b'])
    expect(h.manager.lastState()?.checklist?.totalOpenCount).toBe(1)

    h.setOpen([])
    h.director.onTodoChanged({ reason: 'status', todoId: 'b' })
    expect(h.manager.lastState()?.checklist).toBeNull()
  })

  it('未知实例抛 ERR_NOT_FOUND_001', () => {
    const h = createHarness()
    h.director.init()
    try {
      h.director.handleIntent({ instanceId: 'missing', type: 'left-click' })
      throw new Error('expected error')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe(ERROR_CODES.NOT_FOUND_001)
    }
  })
})

describe('PetDirector 语义映射', () => {
  it('manifest 未定义状态回退 defaultState 或 idle', () => {
    const h = createHarness()
    expect(h.director.mapSemanticToPackState('focus', null)).toBe('focus')
    expect(h.director.mapSemanticToPackState('sleep', null)).toBe('idle')
    expect(
      h.director.mapSemanticToPackState('sleep', { defaultState: 'idle', states: { idle: {}, focus: {} } })
    ).toBe('idle')
    expect(
      h.director.mapSemanticToPackState('alert', { defaultState: 'idle', states: { idle: {}, alert: {} } })
    ).toBe('alert')
    expect(h.director.mapSemanticToPackState('focus', { defaultState: 'idle', states: { idle: {} } })).toBe('idle')
  })

  it('贴边菜单意图转交窗口管理器', () => {
    const h = createHarness()
    for (const type of ['menu-dock-left', 'menu-dock-right', 'menu-dock-bottom', 'menu-undock'] as const) {
      expect(h.director.handleIntent({ instanceId: 'pet-1', type }).accepted).toBe(true)
    }
    expect(h.manager.docks).toEqual(['left', 'right', 'bottom', null])
  })
})
