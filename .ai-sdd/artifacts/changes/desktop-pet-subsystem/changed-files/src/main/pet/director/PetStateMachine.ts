import type { BubbleType, PetSemanticState } from '../../../shared/types'

/** 状态/气泡优先级（contracts §4.4）。 */
export const PET_PRIORITY = {
  reminder: 100,
  feedback: 80,
  todoChange: 60,
  idleRandom: 20
} as const

/** 冷却/展示时长骨架默认（可调常量，待 T-3 阶段确认）。 */
export const PET_COOLDOWN_MS = {
  reminderDuration: 8000,
  feedback: 3000,
  todoCount: 60000,
  overdue: 300000,
  celebrate: 6000
} as const

const BUBBLE_COOLDOWN_MS: Record<BubbleType, number> = {
  reminder: 0,
  'todo-completed': PET_COOLDOWN_MS.feedback,
  'todo-added': PET_COOLDOWN_MS.feedback,
  'todo-count': PET_COOLDOWN_MS.todoCount,
  'no-todo': PET_COOLDOWN_MS.todoCount,
  overdue: PET_COOLDOWN_MS.overdue
}

export interface AcquireOptions {
  /** 锁定当前状态，低优先级不可覆盖，直到 release。 */
  lock?: boolean
  /** 允许以较低优先级打断当前非锁定状态（如新增待办打断庆祝）。 */
  force?: boolean
}

export interface BaseSignals {
  hasOpen: boolean
}

/**
 * 宠物状态机：优先级/互斥单槽/冷却骨架、提醒锁定与常规态推导。
 */
export class PetStateMachine {
  private state: PetSemanticState = 'idle'
  private priority = 0
  private locked = false
  private readonly lastEmitAt = new Map<BubbleType, number>()

  acquire(state: PetSemanticState, priority: number, opts: AcquireOptions = {}): boolean {
    // 提醒锁定期间拒绝一切低优先级（含 force 打断）
    if (this.locked && priority < this.priority) return false
    if (!opts.force && priority < this.priority) return false
    this.state = state
    this.priority = priority
    this.locked = opts.lock === true
    return true
  }

  release(state: PetSemanticState): boolean {
    if (this.state !== state) return false
    this.state = 'idle'
    this.priority = 0
    this.locked = false
    return true
  }

  tryAcquireLower(state: PetSemanticState, priority: number): boolean {
    if (this.locked || priority < this.priority) return false
    this.state = state
    this.priority = priority
    return true
  }

  /** 当前状态是否接受指定优先级的事件/气泡。 */
  canAcceptPriority(priority: number): boolean {
    if (this.locked) return priority >= this.priority
    return priority >= this.priority
  }

  deriveBaseState(signals: BaseSignals): PetSemanticState {
    return signals.hasOpen ? 'focus' : 'idle'
  }

  /** 同类型气泡冷却判定；通过时记录本次产出时间。 */
  canEmit(bubbleType: BubbleType, now: number): boolean {
    const cooldown = BUBBLE_COOLDOWN_MS[bubbleType] ?? 0
    const last = this.lastEmitAt.get(bubbleType)
    if (last !== undefined && now - last < cooldown) return false
    this.lastEmitAt.set(bubbleType, now)
    return true
  }

  isLocked(): boolean {
    return this.locked
  }

  current(): PetSemanticState {
    return this.state
  }

  currentPriority(): number {
    return this.priority
  }
}
