import type {
  BubbleType,
  PetBubbleMode,
  PetBubbleView,
  ReminderPayloadDTO,
  TodoDTO
} from '../../../shared/types'
import { PET_COOLDOWN_MS, PET_PRIORITY, type PetStateMachine } from './PetStateMachine'

export interface BubbleSignals {
  hasOpen: boolean
  todayOpenCount: number
  earliestOverdue: TodoDTO | null
}

export interface BubbleEvent {
  /** create=新增反馈；status=状态变化（completed 表示变为完成）；recompute=常规重算。 */
  reason: 'create' | 'status' | 'recompute'
  completed?: boolean
}

/** 气泡文案生成与展示策略：单气泡互斥、优先级、冷却与 always/occasional 模式。 */
export class PetBubblePolicy {
  private seq = 0

  private nextId(): string {
    this.seq += 1
    return `bubble-${this.seq}`
  }

  buildTodoCountBubble(todayOpenCount: number): PetBubbleView {
    return {
      id: this.nextId(),
      type: 'todo-count',
      text: `今日还有 ${todayOpenCount} 项待办未完成`,
      priority: PET_PRIORITY.todoChange
    }
  }

  buildNoTodoBubble(): PetBubbleView {
    return {
      id: this.nextId(),
      type: 'no-todo',
      text: '今天没有未完成待办，可以休息一下',
      priority: PET_PRIORITY.todoChange
    }
  }

  buildAddFeedback(): PetBubbleView {
    return {
      id: this.nextId(),
      type: 'todo-added',
      text: '已添加新待办',
      priority: PET_PRIORITY.todoChange
    }
  }

  buildCompleteFeedback(): PetBubbleView {
    return {
      id: this.nextId(),
      type: 'todo-completed',
      text: '已完成一项待办，继续保持',
      priority: PET_PRIORITY.feedback
    }
  }

  buildOverdueBubble(earliestOverdue: TodoDTO): PetBubbleView {
    return {
      id: this.nextId(),
      type: 'overdue',
      text: `有逾期未完成待办：${earliestOverdue.content}`,
      priority: PET_PRIORITY.todoChange
    }
  }

  buildReminderBubble(payload: ReminderPayloadDTO): PetBubbleView {
    const todayNewCount = payload.todayNew.length
    const openCount = payload.openItems.length
    let text: string
    if (todayNewCount > 0) {
      text = `今天新增了 ${todayNewCount} 项待办，记得及时处理`
    } else if (openCount > 0) {
      text = `还有 ${openCount} 项待办未完成，该复盘一下了`
    } else {
      text = '今日待办已清空，记得收尾本周周报'
    }
    return {
      id: this.nextId(),
      type: 'reminder',
      text,
      priority: PET_PRIORITY.reminder
    }
  }

  /**
   * 根据事件、信号、模式与冷却决定是否产出气泡；不产出返回 null。
   * - 提醒锁定/更高优先级状态期间拒绝低优先级气泡；
   * - occasional 模式的常规重算仅保留逾期提醒，不逐次产出数量提示。
   */
  decide(
    event: BubbleEvent,
    signals: BubbleSignals,
    mode: PetBubbleMode,
    now: number,
    stateMachine: PetStateMachine
  ): PetBubbleView | null {
    let candidate: PetBubbleView | null = null

    if (event.reason === 'create') {
      candidate = this.buildAddFeedback()
    } else if (event.reason === 'status' && event.completed) {
      candidate = this.buildCompleteFeedback()
    } else {
      if (mode === 'occasional') {
        candidate = signals.earliestOverdue ? this.buildOverdueBubble(signals.earliestOverdue) : null
      } else if (signals.earliestOverdue) {
        candidate = this.buildOverdueBubble(signals.earliestOverdue)
      } else if (signals.hasOpen && signals.todayOpenCount > 0) {
        candidate = this.buildTodoCountBubble(signals.todayOpenCount)
      } else if (!signals.hasOpen) {
        candidate = this.buildNoTodoBubble()
      }
    }

    if (!candidate) return null
    if (!stateMachine.canAcceptPriority(candidate.priority)) return null
    if (!stateMachine.canEmit(candidate.type, now)) return null
    return candidate
  }

  /** 提醒展示时长（骨架常量）。 */
  get reminderDurationMs(): number {
    return PET_COOLDOWN_MS.reminderDuration
  }

  /** 气泡类型数量（供断言禁用旧语义时遍历）。 */
  static readonly BUBBLE_TYPES: readonly BubbleType[] = [
    'reminder',
    'todo-count',
    'no-todo',
    'todo-added',
    'todo-completed',
    'overdue'
  ]
}
