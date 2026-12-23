import { screen } from 'electron'
import type { PetBubbleMode, PetDockEdge, PetInstanceState, PetSubsystemState } from '../../shared/types'
import {
  PET_DEFAULT_BUBBLE_MODE,
  PET_DEFAULT_PACK_ID,
  PET_DEFAULT_POSITION_INSET,
  PET_DEFAULT_SIZE,
  PET_LEGACY_PET_STATE_KEY,
  PET_MAX_INSTANCES,
  PET_SUBSYSTEM_STATE_KEY,
  WIDGET_STATE_KEY
} from '../../shared/pet'
import type { SettingRepository } from '../repositories/settingRepository'
import { logger } from '../utils/logger'

export interface PetPosition {
  x: number
  y: number
}

export interface PetStateStoreOptions {
  /** 默认位置提供者（便于单测注入）；缺省取主屏可用区右上内缩。 */
  defaultPosition?: () => PetPosition
  /** 默认边长；缺省 PET_DEFAULT_SIZE。 */
  defaultSize?: number
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

function defaultPositionFromScreen(size: number): PetPosition {
  const area = screen.getPrimaryDisplay().workArea
  const x = clamp(area.x + area.width - size - PET_DEFAULT_POSITION_INSET, area.x, area.x + area.width - size)
  const y = clamp(area.y + PET_DEFAULT_POSITION_INSET, area.y, area.y + area.height - size)
  return { x, y }
}

function isDockEdge(value: unknown): value is PetDockEdge {
  return value === 'left' || value === 'right' || value === 'bottom'
}

function parseJson(raw: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * 宠物子系统状态持久化：读写 `app_setting['pet_subsystem_state']`、字段容错回退、
 * 旧配置一次性迁移（删除 `widget_pet_state`，保留 `widget_state`）。
 * 不触碰任何业务表；异常回退默认且不阻塞启动。
 */
export class PetStateStore {
  private state: PetSubsystemState | null = null

  constructor(
    private readonly settings: SettingRepository,
    private readonly options: PetStateStoreOptions = {}
  ) {}

  private get defaultSize(): number {
    return this.options.defaultSize ?? PET_DEFAULT_SIZE
  }

  private defaultPosition(): PetPosition {
    if (this.options.defaultPosition) return this.options.defaultPosition()
    try {
      return defaultPositionFromScreen(this.defaultSize)
    } catch {
      return { x: 0, y: 0 }
    }
  }

  private createDefaultInstance(id = 'pet-1'): PetInstanceState {
    return {
      id,
      packId: PET_DEFAULT_PACK_ID,
      position: this.defaultPosition(),
      size: this.defaultSize,
      displayId: null,
      visible: true
    }
  }

  private createDefaultState(migratedFromWidgetState = false): PetSubsystemState {
    return {
      version: 1,
      activePackId: PET_DEFAULT_PACK_ID,
      bubbleMode: PET_DEFAULT_BUBBLE_MODE,
      migratedFromWidgetState,
      instances: [this.createDefaultInstance()]
    }
  }

  private normalizeInstance(raw: unknown, index: number): PetInstanceState {
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
    const fallback = this.createDefaultInstance(index === 0 ? 'pet-1' : `pet-${index + 1}`)
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : fallback.id
    const packId = typeof obj.packId === 'string' && obj.packId.trim() ? obj.packId.trim() : fallback.packId
    const rawPos = obj.position as Record<string, unknown> | undefined
    const position =
      rawPos && isFiniteNumber(rawPos.x) && isFiniteNumber(rawPos.y)
        ? { x: Math.round(rawPos.x), y: Math.round(rawPos.y) }
        : fallback.position
    const size = isFiniteNumber(obj.size) && obj.size > 0 ? Math.round(obj.size) : fallback.size
    const displayId = isFiniteNumber(obj.displayId) ? obj.displayId : null
    const visible = typeof obj.visible === 'boolean' ? obj.visible : fallback.visible
    const suspended = typeof obj.suspended === 'boolean' ? obj.suspended : undefined
    return {
      id,
      packId,
      position,
      size,
      displayId,
      visible,
      ...(suspended !== undefined ? { suspended } : {}),
      ...(isDockEdge(obj.dock) ? { dock: obj.dock } : {})
    }
  }

  private normalizeState(raw: Record<string, unknown>): PetSubsystemState {
    const bubbleMode: PetBubbleMode = raw.bubbleMode === 'occasional' ? 'occasional' : PET_DEFAULT_BUBBLE_MODE
    const activePackId =
      typeof raw.activePackId === 'string' && raw.activePackId.trim()
        ? raw.activePackId.trim()
        : PET_DEFAULT_PACK_ID
    let instances: PetInstanceState[] = []
    if (Array.isArray(raw.instances)) {
      instances = raw.instances.slice(0, PET_MAX_INSTANCES).map((item, index) => this.normalizeInstance(item, index))
      if (raw.instances.length > PET_MAX_INSTANCES) {
        logger.warn('pet instances truncated to max', { max: PET_MAX_INSTANCES, given: raw.instances.length })
      }
    }
    if (instances.length === 0) {
      instances = [this.createDefaultInstance()]
    }
    return {
      version: 1,
      activePackId,
      bubbleMode,
      migratedFromWidgetState: raw.migratedFromWidgetState === true,
      instances
    }
  }

  private migrateFromLegacy(): { state: PetSubsystemState; migrated: boolean } {
    const legacyPositionRaw = parseJson(this.settings.get(PET_LEGACY_PET_STATE_KEY))
    const widgetStateRaw = parseJson(this.settings.get(WIDGET_STATE_KEY))
    const state = this.createDefaultState()
    let migrated = false
    if (legacyPositionRaw && typeof legacyPositionRaw === 'object') {
      const pos = legacyPositionRaw as Record<string, unknown>
      if (isFiniteNumber(pos.x) && isFiniteNumber(pos.y)) {
        state.instances[0].position = { x: Math.round(pos.x), y: Math.round(pos.y) }
        migrated = true
      }
    }
    if (widgetStateRaw && typeof widgetStateRaw === 'object') {
      const widget = widgetStateRaw as Record<string, unknown>
      if (typeof widget.visible === 'boolean') {
        state.instances[0].visible = widget.visible
        migrated = true
      }
    }
    state.migratedFromWidgetState = migrated
    return { state, migrated }
  }

  /** 读取状态：命中则规范化返回；缺失/损坏则尝试一次性迁移并回退默认。 */
  load(): PetSubsystemState {
    const rawText = this.settings.get(PET_SUBSYSTEM_STATE_KEY)
    if (rawText) {
      const parsed = parseJson(rawText)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>
        if (obj.version === 1) {
          this.state = this.normalizeState(obj)
          return this.clone(this.state)
        }
        logger.warn('pet state version unsupported, fallback to default', { version: obj.version })
      } else {
        logger.warn('pet state json invalid, fallback to migration/default')
      }
    }
    try {
      const { state, migrated } = this.migrateFromLegacy()
      this.state = state
      this.settings.set(PET_SUBSYSTEM_STATE_KEY, JSON.stringify(state))
      if (migrated) {
        this.settings.delete(PET_LEGACY_PET_STATE_KEY)
      }
      return this.clone(state)
    } catch (error) {
      logger.warn('pet state migration failed, fallback to default', {
        message: error instanceof Error ? error.message : String(error)
      })
      this.state = this.createDefaultState()
      return this.clone(this.state)
    }
  }

  private clone(state: PetSubsystemState): PetSubsystemState {
    return JSON.parse(JSON.stringify(state)) as PetSubsystemState
  }

  getState(): PetSubsystemState {
    if (!this.state) return this.load()
    return this.clone(this.state)
  }

  getInstance(id: string): PetInstanceState | null {
    if (!this.state) this.load()
    const found = this.state?.instances.find((item) => item.id === id)
    return found ? { ...found, position: { ...found.position } } : null
  }

  save(state: PetSubsystemState): void {
    const normalized = this.normalizeState(JSON.parse(JSON.stringify(state)) as Record<string, unknown>)
    this.state = normalized
    this.settings.set(PET_SUBSYSTEM_STATE_KEY, JSON.stringify(normalized))
  }
}
