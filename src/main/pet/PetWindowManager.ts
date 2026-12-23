import { screen } from 'electron'
import { AppError, ERROR_CODES } from '../../shared/errors'
import {
  PET_DEFAULT_PACK_ID,
  PET_MAX_INSTANCES,
  PET_SUBSYSTEM_STATE_KEY
} from '../../shared/pet'
import { dockOffset, dockedPosition, petBodyRect, resolveDockEdge, type PetBodyRect } from '../../shared/petDock'
import type {
  PetBubbleMode,
  PetDockEdge,
  PetInstanceState,
  PetInstanceViewDTO,
  PetPackManifest,
  PetStateChangedPayload,
  PetSubsystemState
} from '../../shared/types'
import type { BroadcastFn } from '../services/broadcast'
import type { PetStateStore } from './PetStateStore'
import { resolveVisiblePosition, step, workAreaOf, type Point, type WorkArea } from './physics'
import {
  PetWindowController,
  type PetControllerHooks,
  type PetDragInput,
  type PetDragResult
} from './PetWindowController'

export const PET_PERSIST_DEBOUNCE_MS = 150
const PET_FLING_TICK_MS = 16
const PET_ADD_POSITION_OFFSET = 24

export interface PetWindowManagerDeps {
  store: PetStateStore
  broadcast: BroadcastFn
  /** 取宠物包 manifest，用于得知人物在窗口内的范围；缺省按默认包处理。 */
  getManifest?: (packId: string) => PetPackManifest | null
  createController?: (instance: PetInstanceState, hooks: PetControllerHooks) => PetWindowController
}

interface FlingEntry {
  vx: number
  vy: number
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function defaultView(instance: PetInstanceState): PetInstanceViewDTO {
  return {
    instanceId: instance.id,
    packId: instance.packId,
    visible: instance.visible,
    size: instance.size,
    position: { ...instance.position },
    semanticState: 'idle',
    animationKey: 'idle',
    bubble: null,
    checklist: null,
    canAddPet: true,
    canRemovePet: false,
    dock: instance.dock ?? null
  }
}

/**
 * 宠物窗口管理器：多实例注册表（默认 1、上限 3）、创建/新增/显隐/切换、
 * 位置防抖持久化、显示器变更回退、甩抛物理步进与视图广播。
 */
export class PetWindowManager {
  private state: PetSubsystemState
  private readonly instances = new Map<string, PetInstanceState>()
  private readonly controllers = new Map<string, PetWindowController>()
  private readonly views = new Map<string, PetInstanceViewDTO>()
  private readonly flings = new Map<string, FlingEntry>()
  private flingTimer: NodeJS.Timeout | null = null
  private persistTimer: NodeJS.Timeout | null = null
  private lastTick = 0
  private disposed = false
  private visibilityCallback: ((visible: boolean) => void) | null = null

  constructor(private readonly deps: PetWindowManagerDeps) {
    this.state = deps.store.getState()
  }

  set onVisibilityChange(callback: ((visible: boolean) => void) | null) {
    this.visibilityCallback = callback
  }

  private get createController(): (instance: PetInstanceState, hooks: PetControllerHooks) => PetWindowController {
    if (this.deps.createController) return this.deps.createController
    return (instance, hooks) =>
      new PetWindowController(
        instance.id,
        { position: instance.position, size: instance.size, visible: instance.visible },
        hooks
      )
  }

  init(): void {
    this.state = this.deps.store.load()
    const instances = this.state.instances.slice(0, PET_MAX_INSTANCES)
    if (instances.length === 0) instances.push(this.state.instances[0])
    const { areas, primary } = this.displays()
    let positionChanged = false
    for (const instance of instances) {
      // 防御：同一 id 只保留一个实例，避免重复窗口
      if (this.instances.has(instance.id)) continue
      // 迁移/历史坐标可能来自旧浮标尺寸，按当前 size 回退到可见区，避免窗口落在屏幕外
      const visible = this.resolvePosition(instance, areas, primary)
      if (visible.x !== instance.position.x || visible.y !== instance.position.y) {
        instance.position = { ...visible }
        positionChanged = true
      }
      this.instances.set(instance.id, clone(instance))
      this.views.set(instance.id, defaultView(instance))
      this.spawnController(instance)
    }
    if (positionChanged) this.persistNow()
    try {
      screen.on('display-removed', this.handleDisplayChanged)
      screen.on('display-metrics-changed', this.handleDisplayChanged)
    } catch {
      // 无显示器事件能力时忽略
    }
  }

  private spawnController(instance: PetInstanceState): PetWindowController {
    const hooks: PetControllerHooks = {
      onPositionChange: (position) => {
        const current = this.instances.get(instance.id)
        if (!current) return
        current.position = { x: position.x, y: position.y }
        this.schedulePersist()
      },
      onDragEnd: (velocity, offset) => {
        const current = this.instances.get(instance.id)
        if (!current) return
        const edge = resolveDockEdge(offset, this.bodyOf(current), current.size)
        if (edge) {
          this.dock(instance.id, edge)
          return
        }
        this.startFling(instance.id, velocity.vx, velocity.vy)
      },
      onClosed: () => {
        this.controllers.delete(instance.id)
        this.stopFling(instance.id)
      }
    }
    const controller = this.createController(clone(instance), hooks)
    this.controllers.set(instance.id, controller)
    return controller
  }

  private displays(): { areas: WorkArea[]; primary: WorkArea } {
    try {
      const all = screen.getAllDisplays().map((display) => display.workArea)
      const primary = screen.getPrimaryDisplay().workArea
      return { areas: all, primary }
    } catch {
      const fallback = { x: 0, y: 0, width: 1920, height: 1080 }
      return { areas: [fallback], primary: fallback }
    }
  }

  private bodyOf(instance: PetInstanceState): PetBodyRect {
    return petBodyRect(this.deps.getManifest?.(instance.packId) ?? null, instance.size)
  }

  /** 贴边的宠物重新贴住同一条边（分辨率/显示器可能已变化），其余按可见区回退。 */
  private resolvePosition(instance: PetInstanceState, areas: WorkArea[], primary: WorkArea): Point {
    if (instance.dock) {
      const area = workAreaOf(instance.position, instance.size, areas) ?? primary
      return dockedPosition(instance.dock, instance.position, area, instance.size)
    }
    return resolveVisiblePosition(instance.position, areas, primary, instance.size)
  }

  private handleDisplayChanged = (): void => {
    if (this.disposed) return
    const { areas, primary } = this.displays()
    for (const instance of this.instances.values()) {
      const next = this.resolvePosition(instance, areas, primary)
      if (next.x !== instance.position.x || next.y !== instance.position.y) {
        instance.position = { ...next }
        this.controllers.get(instance.id)?.applyPosition(next)
      }
    }
    this.persistNow()
  }

  private schedulePersist(): void {
    if (this.persistTimer) return
    this.persistTimer = setTimeout(() => this.persistNow(), PET_PERSIST_DEBOUNCE_MS)
    this.persistTimer.unref?.()
  }

  persistNow(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
      this.persistTimer = null
    }
    this.state = {
      ...this.state,
      version: 1,
      instances: Array.from(this.instances.values()).map((instance) => clone(instance))
    }
    try {
      this.deps.store.save(this.state)
    } catch {
      // 持久化失败不阻断主流程
    }
  }

  private notifyVisibility(): void {
    this.visibilityCallback?.(this.isAnyVisible())
  }

  private viewFor(instance: PetInstanceState): PetInstanceViewDTO {
    const base = this.views.get(instance.id) ?? defaultView(instance)
    const view: PetInstanceViewDTO = {
      ...base,
      instanceId: instance.id,
      packId: instance.packId,
      visible: instance.visible,
      size: instance.size,
      position: { ...instance.position },
      canAddPet: this.instances.size < PET_MAX_INSTANCES,
      canRemovePet: this.instances.size > 1,
      dock: instance.dock ?? null
    }
    this.views.set(instance.id, view)
    return view
  }

  private requireInstance(instanceId: string): PetInstanceState {
    const instance = this.instances.get(instanceId)
    if (!instance) throw new AppError(ERROR_CODES.NOT_FOUND_001)
    return instance
  }

  listInstanceIds(): string[] {
    return Array.from(this.instances.keys())
  }

  isAnyVisible(): boolean {
    return Array.from(this.instances.values()).some((instance) => instance.visible)
  }

  getSnapshot(instanceId: string): PetInstanceViewDTO {
    const instance = this.requireInstance(instanceId)
    return clone(this.viewFor(instance))
  }

  broadcastState(instanceId: string, viewState: PetInstanceViewDTO): void {
    const instance = this.instances.get(instanceId)
    if (!instance) return
    const merged: PetInstanceViewDTO = {
      ...viewState,
      instanceId,
      packId: instance.packId,
      visible: instance.visible,
      size: instance.size,
      position: { ...instance.position },
      canAddPet: this.instances.size < PET_MAX_INSTANCES,
      canRemovePet: this.instances.size > 1,
      dock: instance.dock ?? null
    }
    this.views.set(instanceId, merged)
    const payload: PetStateChangedPayload = { instanceId, state: clone(merged) }
    this.deps.broadcast('pet:state-changed', payload)
  }

  private broadcastInstance(instance: PetInstanceState): void {
    const view = this.viewFor(instance)
    const payload: PetStateChangedPayload = { instanceId: instance.id, state: clone(view) }
    this.deps.broadcast('pet:state-changed', payload)
  }

  addInstance(): { accepted: boolean; instanceId?: string } {
    if (this.instances.size >= PET_MAX_INSTANCES) return { accepted: false }
    let index = 1
    while (this.instances.has(`pet-${index}`)) index += 1
    const id = `pet-${index}`
    const first = this.instances.values().next().value as PetInstanceState | undefined
    const size = first?.size ?? this.state.instances[0]?.size ?? 96
    const basePos: Point = first
      ? { x: first.position.x + PET_ADD_POSITION_OFFSET * index, y: first.position.y + PET_ADD_POSITION_OFFSET * index }
      : { x: 0, y: 0 }
    const { areas, primary } = this.displays()
    const position = resolveVisiblePosition(basePos, areas, primary, size)
    const instance: PetInstanceState = {
      id,
      packId: first?.packId ?? this.state.activePackId ?? PET_DEFAULT_PACK_ID,
      position,
      size,
      displayId: null,
      visible: true
    }
    this.instances.set(id, instance)
    this.views.set(id, defaultView(instance))
    this.spawnController(instance)
    this.persistNow()
    this.notifyVisibility()
    this.broadcastInstance(instance)
    return { accepted: true, instanceId: id }
  }

  /** 移除并销毁一个宠物实例（至少保留 1 只）；成功返回 true。 */
  removeInstance(instanceId: string): boolean {
    const instance = this.instances.get(instanceId)
    if (!instance) return false
    if (this.instances.size <= 1) return false
    this.stopFling(instanceId)
    const controller = this.controllers.get(instanceId)
    this.controllers.delete(instanceId)
    controller?.destroy()
    this.instances.delete(instanceId)
    this.views.delete(instanceId)
    this.persistNow()
    this.notifyVisibility()
    for (const remaining of this.instances.values()) this.broadcastInstance(remaining)
    return true
  }

  hide(instanceId: string): boolean {
    const instance = this.instances.get(instanceId)
    if (!instance) return false
    instance.visible = false
    this.controllers.get(instanceId)?.hide()
    this.stopFling(instanceId)
    this.persistNow()
    this.notifyVisibility()
    this.broadcastInstance(instance)
    return true
  }

  show(instanceId: string): boolean {
    const instance = this.instances.get(instanceId)
    if (!instance) return false
    instance.visible = true
    this.controllers.get(instanceId)?.showInactive()
    this.persistNow()
    this.notifyVisibility()
    this.broadcastInstance(instance)
    return true
  }

  hideAll(): void {
    for (const instance of this.instances.values()) {
      instance.visible = false
      this.controllers.get(instance.id)?.hide()
      this.stopFling(instance.id)
    }
    this.persistNow()
    this.notifyVisibility()
    for (const instance of this.instances.values()) this.broadcastInstance(instance)
  }

  showAll(): void {
    for (const instance of this.instances.values()) {
      instance.visible = true
      this.controllers.get(instance.id)?.showInactive()
    }
    this.persistNow()
    this.notifyVisibility()
    for (const instance of this.instances.values()) this.broadcastInstance(instance)
  }

  toggleVisibility(): boolean {
    if (this.isAnyVisible()) {
      this.hideAll()
      return false
    }
    this.showAll()
    return true
  }

  setIgnoreMouse(instanceId: string, ignore: boolean): { applied: boolean } {
    this.requireInstance(instanceId)
    const controller = this.controllers.get(instanceId)
    return { applied: controller ? controller.setIgnoreMouse(ignore) : false }
  }

  handleDrag(instanceId: string, input: PetDragInput): PetDragResult {
    const instance = this.requireInstance(instanceId)
    const controller = this.controllers.get(instanceId)
    if (!controller) throw new AppError(ERROR_CODES.NOT_FOUND_001)
    const body = this.bodyOf(instance)
    const startOffset = instance.dock ? dockOffset(instance.dock, body, instance.size) : { x: 0, y: 0 }
    // 真正拖动才离开边缘；只是点一下（start → end）保持贴边
    if (input.phase === 'move' && instance.dock) this.dock(instanceId, null)
    return controller.handleDrag(input, { body, startOffset })
  }

  /** 贴到屏幕边缘；edge 为 null 时离开边缘。 */
  dock(instanceId: string, edge: PetDockEdge | null): boolean {
    const instance = this.instances.get(instanceId)
    if (!instance) return false
    if (edge) {
      this.stopFling(instanceId)
      const { areas, primary } = this.displays()
      const area = workAreaOf(instance.position, instance.size, areas) ?? primary
      instance.position = dockedPosition(edge, instance.position, area, instance.size)
      this.controllers.get(instanceId)?.setBounds(instance.position)
    }
    instance.dock = edge
    this.schedulePersist()
    this.broadcastInstance(instance)
    return true
  }

  setActivePack(packId: string): void {
    this.state.activePackId = packId
    for (const instance of this.instances.values()) {
      instance.packId = packId
      this.broadcastInstance(instance)
    }
    this.persistNow()
  }

  setBubbleMode(mode: PetBubbleMode): void {
    this.state.bubbleMode = mode
    this.persistNow()
  }

  getActivePackId(): string {
    return this.state.activePackId
  }

  getBubbleMode(): PetBubbleMode {
    return this.state.bubbleMode
  }

  /** 持久化键名（供测试与诊断引用）。 */
  static get stateKey(): string {
    return PET_SUBSYSTEM_STATE_KEY
  }

  private startFling(instanceId: string, vx: number, vy: number): void {
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return
    const speed = Math.hypot(vx, vy)
    if (speed <= 0) return
    this.flings.set(instanceId, { vx, vy })
    if (!this.flingTimer) {
      this.lastTick = Date.now()
      this.flingTimer = setInterval(() => this.tickFling(), PET_FLING_TICK_MS)
      this.flingTimer.unref?.()
    }
  }

  private stopFling(instanceId: string): void {
    this.flings.delete(instanceId)
    if (this.flings.size === 0 && this.flingTimer) {
      clearInterval(this.flingTimer)
      this.flingTimer = null
    }
  }

  private tickFling(): void {
    if (this.disposed) return
    const now = Date.now()
    const dt = Math.max(0, (now - this.lastTick) / 1000)
    this.lastTick = now
    const { areas } = this.displays()
    for (const [instanceId, entry] of Array.from(this.flings.entries())) {
      const instance = this.instances.get(instanceId)
      const controller = this.controllers.get(instanceId)
      if (!instance || !controller) {
        this.flings.delete(instanceId)
        continue
      }
      const current = controller.getPosition()
      const next = step(
        { x: current.x, y: current.y, vx: entry.vx, vy: entry.vy, size: instance.size },
        dt,
        areas
      )
      instance.position = { x: next.x, y: next.y }
      controller.setBounds(instance.position)
      entry.vx = next.vx
      entry.vy = next.vy
      if (next.vx === 0 && next.vy === 0) {
        this.flings.delete(instanceId)
      }
    }
    if (this.flings.size === 0) {
      if (this.flingTimer) {
        clearInterval(this.flingTimer)
        this.flingTimer = null
      }
      this.persistNow()
    } else {
      this.schedulePersist()
    }
  }

  dispose(): void {
    this.disposed = true
    if (this.flingTimer) {
      clearInterval(this.flingTimer)
      this.flingTimer = null
    }
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
      this.persistTimer = null
    }
    try {
      screen.removeListener('display-removed', this.handleDisplayChanged)
      screen.removeListener('display-metrics-changed', this.handleDisplayChanged)
    } catch {
      // 忽略监听清理失败
    }
    this.persistNow()
    for (const controller of this.controllers.values()) controller.destroy()
    this.controllers.clear()
  }
}
