import { describe, expect, it } from 'vitest'
import type { ReminderPayloadDTO, TodoDTO } from '../../src/shared/types'
import { PetBubblePolicy } from '../../src/main/pet/director/PetBubblePolicy'
import { PET_COOLDOWN_MS, PET_PRIORITY, PetStateMachine } from '../../src/main/pet/director/PetStateMachine'

function todo(id: string, content: string, todoDate = '2026-12-22'): TodoDTO {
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

const FORBIDDEN_WORDS = ['余额', 'Token', 'DSH', 'Agent 会话', 'Agent会话']

function assertNoForbidden(text: string): void {
  for (const word of FORBIDDEN_WORDS) {
    expect(text.includes(word)).toBe(false)
  }
}

describe('PetBubblePolicy 文案生成', () => {
  const policy = new PetBubblePolicy()

  it('五项文案类型/优先级/语义正确且不含旧语义', () => {
    const count = policy.buildTodoCountBubble(3)
    expect(count.type).toBe('todo-count')
    expect(count.text).toContain('3')
    expect(count.priority).toBe(PET_PRIORITY.todoChange)

    const noTodo = policy.buildNoTodoBubble()
    expect(noTodo.type).toBe('no-todo')
    expect(noTodo.priority).toBe(PET_PRIORITY.todoChange)

    const added = policy.buildAddFeedback()
    expect(added.type).toBe('todo-added')
    expect(added.priority).toBe(PET_PRIORITY.todoChange)

    const completed = policy.buildCompleteFeedback()
    expect(completed.type).toBe('todo-completed')
    expect(completed.priority).toBe(PET_PRIORITY.feedback)

    const overdue = policy.buildOverdueBubble(todo('t1', '提交周报'))
    expect(overdue.type).toBe('overdue')
    expect(overdue.text).toContain('提交周报')
    expect(overdue.priority).toBe(PET_PRIORITY.todoChange)

    for (const bubble of [count, noTodo, added, completed, overdue]) {
      assertNoForbidden(bubble.text)
    }
  })

  it('提醒气泡优先级 100，并基于今日新增/未完成数量生成', () => {
    const payload: ReminderPayloadDTO = {
      date: '2026-12-23',
      todayNew: [todo('a', '新待办1'), todo('b', '新待办2')],
      openItems: [todo('a', '新待办1'), todo('b', '新待办2'), todo('c', '旧待办')],
      isNonWorkday: false
    }
    const bubble = policy.buildReminderBubble(payload)
    expect(bubble.type).toBe('reminder')
    expect(bubble.priority).toBe(PET_PRIORITY.reminder)
    expect(bubble.text).toContain('2')
    assertNoForbidden(bubble.text)

    const empty: ReminderPayloadDTO = { date: '2026-12-23', todayNew: [], openItems: [], isNonWorkday: false }
    const emptyBubble = policy.buildReminderBubble(empty)
    expect(emptyBubble.type).toBe('reminder')
    assertNoForbidden(emptyBubble.text)
  })
})

describe('PetBubblePolicy 决策', () => {
  it('always 模式按信号选择逾期/数量/无待办', () => {
    const policy = new PetBubblePolicy()
    const sm = new PetStateMachine()

    const overdue = policy.decide(
      { reason: 'recompute' },
      { hasOpen: true, todayOpenCount: 0, earliestOverdue: todo('o1', '逾期待办') },
      'always',
      1000,
      sm
    )
    expect(overdue?.type).toBe('overdue')

    const count = policy.decide(
      { reason: 'recompute' },
      { hasOpen: true, todayOpenCount: 2, earliestOverdue: null },
      'always',
      1000,
      sm
    )
    expect(count?.type).toBe('todo-count')

    const none = policy.decide(
      { reason: 'recompute' },
      { hasOpen: false, todayOpenCount: 0, earliestOverdue: null },
      'always',
      1000,
      sm
    )
    expect(none?.type).toBe('no-todo')
  })

  it('occasional 模式常规重算不产出数量/无待办，仅逾期可产出', () => {
    const policy = new PetBubblePolicy()
    const sm = new PetStateMachine()
    expect(
      policy.decide(
        { reason: 'recompute' },
        { hasOpen: true, todayOpenCount: 2, earliestOverdue: null },
        'occasional',
        1000,
        sm
      )
    ).toBeNull()
    expect(
      policy.decide(
        { reason: 'recompute' },
        { hasOpen: false, todayOpenCount: 0, earliestOverdue: null },
        'occasional',
        1000,
        sm
      )
    ).toBeNull()
    const overdue = policy.decide(
      { reason: 'recompute' },
      { hasOpen: true, todayOpenCount: 0, earliestOverdue: todo('o1', '逾期待办') },
      'occasional',
      1000,
      sm
    )
    expect(overdue?.type).toBe('overdue')
  })

  it('冷却期内同类型拒绝', () => {
    const policy = new PetBubblePolicy()
    const sm = new PetStateMachine()
    const now = 10000
    const first = policy.decide(
      { reason: 'create' },
      { hasOpen: true, todayOpenCount: 1, earliestOverdue: null },
      'always',
      now,
      sm
    )
    expect(first?.type).toBe('todo-added')
    const second = policy.decide(
      { reason: 'create' },
      { hasOpen: true, todayOpenCount: 1, earliestOverdue: null },
      'always',
      now + PET_COOLDOWN_MS.feedback - 1,
      sm
    )
    expect(second).toBeNull()
    const third = policy.decide(
      { reason: 'create' },
      { hasOpen: true, todayOpenCount: 1, earliestOverdue: null },
      'always',
      now + PET_COOLDOWN_MS.feedback,
      sm
    )
    expect(third?.type).toBe('todo-added')
  })

  it('提醒锁定期间低优先级气泡被拒绝', () => {
    const policy = new PetBubblePolicy()
    const sm = new PetStateMachine()
    sm.acquire('alert', PET_PRIORITY.reminder, { lock: true })
    const bubble = policy.decide(
      { reason: 'create' },
      { hasOpen: true, todayOpenCount: 1, earliestOverdue: null },
      'always',
      1000,
      sm
    )
    expect(bubble).toBeNull()
  })

  it('completed 反馈气泡优先级为 80', () => {
    const policy = new PetBubblePolicy()
    const sm = new PetStateMachine()
    const bubble = policy.decide(
      { reason: 'status', completed: true },
      { hasOpen: true, todayOpenCount: 1, earliestOverdue: null },
      'always',
      1000,
      sm
    )
    expect(bubble?.type).toBe('todo-completed')
    expect(bubble?.priority).toBe(PET_PRIORITY.feedback)
  })
})
