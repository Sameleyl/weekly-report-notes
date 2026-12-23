import { AppError, ERROR_CODES } from '../../../shared/errors'
import { todayLocal } from '../../../shared/dateWeek'
import { PET_CHECKLIST_LIMIT } from '../../../shared/pet'
import type {
  PetBubbleView,
  PetChecklistItem,
  PetChecklistView,
  PetInstanceViewDTO,
  PetIntentType,
  PetSemanticState,
  ReminderPayloadDTO,
  TodoChangedPayload,
  TodoDTO
} from '../../../shared/types'
import type { PetWindowManager } from '../PetWindowManager'
import { PetBubblePolicy, type BubbleEvent, type BubbleSignals } from './PetBubblePolicy'
import { PET_COOLDOWN_MS, PET_PRIORITY, PetStateMachine } from './PetStateMachine'

/** 只读业务信号端口（由组合根用 TodoRepository 提供）。 */
export interface PetSignalPort {
  listOpen(): TodoDTO[]
  listOpenBefore(date: string): TodoDTO[]
}

/** 业务动作端口（由组合根用 TodoService 提供）。 */
export interface PetBusinessPort {
  setTodoStatus(id: string, completed: boolean): TodoDTO
  listOpen(): TodoDTO[]
}

export interface PetPackStateLookup {
  defaultState?: string
  states?: Record<string, unknown>
}

export interface PetDirectorDeps {
  signals: PetSignalPort
  business: PetBusinessPort
  manager: PetWindowManager
  quit: () => void
  today?: () => string
  now?: () => number
  stateMachine?: PetStateMachine
  bubblePolicy?: PetBubblePolicy
  getManifest?: (packId: string) => PetPackStateLookup | null
}

export interface PetIntentInput {
  instanceId: string
  type: PetIntentType
  todoId?: string
}

/**
 * 宠物导演：待办/提醒/用户意图与宠物表现之间的唯一双向翻译层。
 * 只依赖端口与共享类型，不 import 业务实现类或渲染层。
 */
export class PetDirector {
  private readonly stateMachine: PetStateMachine
  private readonly bubblePolicy: PetBubblePolicy
  private readonly checklists = new Map<string, PetChecklistView | null>()
  private bubble: ReturnType<PetBubblePolicy['buildReminderBubble']> | null = null
  private reminderTimer: ReturnType<typeof setTimeout> | null = null
  private celebrateTimer: ReturnType<typeof setTimeout> | null = null
  private bubbleTimer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: PetDirectorDeps) {
    this.stateMachine = deps.stateMachine ?? new PetStateMachine()
    this.bubblePolicy = deps.bubblePolicy ?? new PetBubblePolicy()
  }

  private today(): string {
    return this.deps.today ? this.deps.today() : todayLocal()
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now()
  }

  /** 启动后推送一次初始状态（不主动产出气泡）。 */
  init(): void {
    this.recompute(undefined, { emitBubble: false })
  }

  /** 配置（气泡模式/宠物包）变化后刷新表现但不产出新气泡。 */
  refresh(): void {
    this.recompute(undefined, { emitBubble: false })
  }

  private clearReminderTimer(): void {
    if (this.reminderTimer) {
      clearTimeout(this.reminderTimer)
      this.reminderTimer = null
    }
  }

  private clearCelebrateTimer(): void {
    if (this.celebrateTimer) {
      clearTimeout(this.celebrateTimer)
      this.celebrateTimer = null
    }
  }

  private clearBubbleTimer(): void {
    if (this.bubbleTimer) {
      clearTimeout(this.bubbleTimer)
      this.bubbleTimer = null
    }
  }

  /** 常规气泡短暂展示后自动消失，不常驻桌面。 */
  private scheduleBubbleClear(bubble: PetBubbleView | null): void {
    this.clearBubbleTimer()
    if (!bubble) return
    const duration = bubble.type === 'overdue' ? PET_COOLDOWN_MS.reminderDuration : PET_COOLDOWN_MS.feedback
    this.bubbleTimer = setTimeout(() => {
      this.bubbleTimer = null
      if (this.stateMachine.isLocked()) return
      if (!this.bubble || this.bubble.id !== bubble.id) return
      this.bubble = null
      this.broadcastAll()
    }, duration)
    this.bubbleTimer.unref?.()
  }

  private scheduleCelebrateEnd(): void {
    this.clearCelebrateTimer()
    this.celebrateTimer = setTimeout(() => {
      this.celebrateTimer = null
      if (this.stateMachine.current() !== 'celebrate') return
      this.bubble = null
      this.recompute(undefined, { emitBubble: false })
    }, PET_COOLDOWN_MS.celebrate)
    this.celebrateTimer.unref?.()
  }

  onTodoChanged(payload: TodoChangedPayload): void {
    if (payload.reason === 'status') {
      const open = this.deps.signals.listOpen()
      const completed = !!payload.todoId && !open.some((item) => item.id === payload.todoId)
      if (completed) {
        this.recompute({ reason: 'status', completed: true })
        return
      }
      this.recompute({ reason: 'recompute' })
      return
    }
    if (payload.reason === 'create') {
      this.recompute({ reason: 'create' })
      return
    }
    this.recompute({ reason: 'recompute' })
  }

  /**
   * 重算常规态与气泡并广播给所有实例。
   * 提醒锁定期间直接返回；提醒结束后由 onReminder 定时器重新调用本方法恢复。
   */
  recompute(feedback?: BubbleEvent, opts: { emitBubble?: boolean } = {}): void {
    if (this.stateMachine.isLocked()) return
    const emitBubble = opts.emitBubble !== false
    const today = this.today()
    const open = this.deps.signals.listOpen()
    const overdue = this.deps.signals.listOpenBefore(today)
    const signals: BubbleSignals = {
      hasOpen: open.length > 0,
      todayOpenCount: open.filter((item) => item.todoDate === today).length,
      earliestOverdue: overdue[0] ?? null
    }

    const anyCompleted = feedback?.reason === 'status' && feedback.completed === true
    if (anyCompleted) {
      // 每完成一项待办就播放一次庆祝动作，定时结束后回到常规态
      this.stateMachine.acquire('celebrate', PET_PRIORITY.feedback, { force: true })
      this.scheduleCelebrateEnd()
    } else if (feedback?.reason === 'create') {
      // 新增待办打断庆祝，回到常规 focus/idle
      this.clearCelebrateTimer()
      this.stateMachine.acquire(
        this.stateMachine.deriveBaseState({ hasOpen: signals.hasOpen }),
        PET_PRIORITY.todoChange,
        { force: true }
      )
    } else {
      this.clearCelebrateTimer()
      this.stateMachine.acquire(
        this.stateMachine.deriveBaseState({ hasOpen: signals.hasOpen }),
        PET_PRIORITY.todoChange,
        { force: true }
      )
    }

    if (emitBubble) {
      const mode = this.deps.manager.getBubbleMode()
      this.bubble = this.bubblePolicy.decide(
        feedback ?? { reason: 'recompute' },
        signals,
        mode,
        this.now(),
        this.stateMachine
      )
      this.scheduleBubbleClear(this.bubble)
    }
    // 待办变化后同步刷新已打开的待办气泡（勾选完成后自动移除该项/清空气泡）
    if (this.checklists.size > 0) {
      const refreshed = this.buildChecklistFrom(open, today)
      for (const [id, existing] of this.checklists) {
        if (existing !== null) this.checklists.set(id, refreshed)
      }
    }
    this.broadcastAll()
  }

  onReminder(payload: ReminderPayloadDTO): void {
    const acquired = this.stateMachine.acquire('alert', PET_PRIORITY.reminder, { lock: true, force: true })
    if (!acquired) return
    this.clearCelebrateTimer()
    this.clearReminderTimer()
    this.clearBubbleTimer()
    this.bubble = this.bubblePolicy.buildReminderBubble(payload)
    this.broadcastAll()
    this.reminderTimer = setTimeout(() => {
      this.reminderTimer = null
      if (!this.stateMachine.release('alert')) return
      this.bubble = null
      this.recompute(undefined, { emitBubble: false })
    }, PET_COOLDOWN_MS.reminderDuration)
    this.reminderTimer.unref?.()
  }

  mapSemanticToPackState(semantic: PetSemanticState, manifest?: PetPackStateLookup | null): string {
    if (!manifest) return semantic === 'sleep' ? 'idle' : semantic
    const states = manifest.states ?? {}
    if (states[semantic]) return semantic
    const fallback = manifest.defaultState
    if (fallback && states[fallback]) return fallback
    return 'idle'
  }

  private broadcastAll(): void {
    const semantic = this.stateMachine.current()
    for (const instanceId of this.deps.manager.listInstanceIds()) {
      const base = this.deps.manager.getSnapshot(instanceId)
      const manifest = this.deps.getManifest ? this.deps.getManifest(base.packId) : null
      const view: PetInstanceViewDTO = {
        ...base,
        semanticState: semantic,
        animationKey: this.mapSemanticToPackState(semantic, manifest),
        bubble: this.bubble ? { ...this.bubble } : null,
        checklist: this.checklists.get(instanceId) ?? null
      }
      this.deps.manager.broadcastState(instanceId, view)
    }
  }

  private buildChecklist(): PetChecklistView | null {
    return this.buildChecklistFrom(this.deps.signals.listOpen(), this.today())
  }

  private buildChecklistFrom(open: TodoDTO[], today: string): PetChecklistView | null {
    if (open.length === 0) return null
    const sorted = [...open].sort((a, b) => {
      if (a.todoDate !== b.todoDate) return a.todoDate < b.todoDate ? -1 : 1
      return a.createdAt - b.createdAt
    })
    const items: PetChecklistItem[] = sorted.slice(0, PET_CHECKLIST_LIMIT).map((todo) => ({
      id: todo.id,
      content: todo.content,
      todoDate: todo.todoDate,
      overdue: todo.todoDate < today
    }))
    return {
      items,
      totalOpenCount: open.length,
      truncated: open.length > PET_CHECKLIST_LIMIT
    }
  }

  handleIntent(input: PetIntentInput): { accepted: boolean } {
    const { instanceId, type } = input
    if (!this.deps.manager.listInstanceIds().includes(instanceId)) {
      throw new AppError(ERROR_CODES.NOT_FOUND_001)
    }
    switch (type) {
      case 'left-click': {
        // 已打开清单时再次左键 = 关闭（toggle）；否则打开，无待办返回 accepted:false 供渲染层播放随机动作
        if (this.checklists.get(instanceId)) {
          this.checklists.set(instanceId, null)
          this.broadcastAll()
          return { accepted: true }
        }
        const checklist = this.buildChecklist()
        this.checklists.set(instanceId, checklist)
        if (!checklist) return { accepted: false }
        this.broadcastAll()
        return { accepted: true }
      }
      case 'toggle-todo': {
        const todoId = input.todoId
        if (!todoId) return { accepted: false }
        try {
          // 清单只含 open 项，点击即标记完成
          this.deps.business.setTodoStatus(todoId, true)
          return { accepted: true }
        } catch {
          return { accepted: false }
        }
      }
      case 'menu-hide-pet':
        return { accepted: this.deps.manager.hide(instanceId) }
      case 'menu-remove-pet': {
        const removed = this.deps.manager.removeInstance(instanceId)
        if (removed) {
          this.checklists.delete(instanceId)
          this.broadcastAll()
        }
        return { accepted: removed }
      }
      case 'menu-dock-left':
        return { accepted: this.deps.manager.dock(instanceId, 'left') }
      case 'menu-dock-right':
        return { accepted: this.deps.manager.dock(instanceId, 'right') }
      case 'menu-dock-bottom':
        return { accepted: this.deps.manager.dock(instanceId, 'bottom') }
      case 'menu-undock':
        return { accepted: this.deps.manager.dock(instanceId, null) }
      case 'menu-add-pet':
        return { accepted: this.deps.manager.addInstance().accepted }
      case 'menu-quit':
        this.deps.quit()
        return { accepted: true }
      case 'menu-placeholder':
        return { accepted: false }
      case 'dismiss-checklist':
        this.checklists.set(instanceId, null)
        this.broadcastAll()
        return { accepted: true }
      default:
        return { accepted: false }
    }
  }

  dispose(): void {
    this.clearReminderTimer()
    this.clearCelebrateTimer()
    this.clearBubbleTimer()
  }
}
