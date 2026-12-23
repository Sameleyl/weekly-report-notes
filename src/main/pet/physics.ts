import { PET_DEFAULT_SIZE } from '../../shared/pet'

export interface WorkArea {
  x: number
  y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export interface PhysicsState {
  x: number
  y: number
  vx: number
  vy: number
  size: number
}

export interface PetPhysicsDefaults {
  /** 抛掷重力（px/s²），取自 dsh-pet GRAVITY。 */
  gravity: number
  /** 碰边恢复系数，取自 dsh-pet RESTITUTION（约 78% 速度保留）。 */
  restitution: number
  /** 接触面切向摩擦（/s），取自 dsh-pet GROUND_FRICTION。 */
  groundFriction: number
  /** 顶部是否反弹（dsh-pet ceilingBounce）。 */
  ceilingBounce: boolean
  /** 甩出速度上限（px/s），取自 dsh-pet MAX_THROW_SPEED。 */
  maxSpeed: number
  /** 法向速度低于它即贴面归零（px/s），取自 dsh-pet REST_NORMAL。 */
  restNormal: number
  /** 切向速度低于它即静止（px/s），取自 dsh-pet REST_TANGENT。 */
  restTangent: number
  /** 单帧最大时间步长（秒），取自 dsh-pet MAX_STEP_DT。 */
  maxDt: number
}

/** 物理默认参数（集中定义，已按 dsh-pet src/shared/physics/constants.ts 与 config.jsonc 回填，T-4）。 */
export const PET_PHYSICS_DEFAULTS: PetPhysicsDefaults = {
  gravity: 1400,
  restitution: 0.78,
  groundFriction: 2.5,
  ceilingBounce: true,
  maxSpeed: 3600,
  restNormal: 40,
  restTangent: 15,
  maxDt: 0.05
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function validWorkArea(area: WorkArea | null | undefined): area is WorkArea {
  return (
    !!area &&
    isFiniteNumber(area.x) &&
    isFiniteNumber(area.y) &&
    isFiniteNumber(area.width) &&
    isFiniteNumber(area.height) &&
    area.width > 0 &&
    area.height > 0
  )
}

/** 把位置夹取到指定可用区内。 */
export function clampToWorkArea(position: Point, area: WorkArea, size: number): Point {
  const x = clamp(position.x, area.x, area.x + Math.max(0, area.width - size))
  const y = clamp(position.y, area.y, area.y + Math.max(0, area.height - size))
  return { x, y }
}

/**
 * 可见区回退：位置完整落在任一显示器可用区内则沿用，否则回退主屏右上内缩点。
 * 纯函数，便于多显示器断开场景单测。
 */
export function resolveVisiblePosition(
  position: Point | null,
  displays: WorkArea[],
  primary: WorkArea,
  size: number
): Point {
  if (position) {
    const visible = displays.some(
      (area) =>
        position.x >= area.x &&
        position.y >= area.y &&
        position.x + size <= area.x + area.width &&
        position.y + size <= area.y + area.height
    )
    if (visible) return { x: Math.round(position.x), y: Math.round(position.y) }
  }
  const fallbackX = clamp(primary.x + primary.width - size - 24, primary.x, primary.x + primary.width - size)
  const fallbackY = clamp(primary.y + 24, primary.y, primary.y + primary.height - size)
  return { x: fallbackX, y: fallbackY }
}

function findDisplayContaining(cx: number, cy: number, displays: WorkArea[]): WorkArea | null {
  for (const area of displays) {
    if (cx >= area.x && cx <= area.x + area.width && cy >= area.y && cy <= area.y + area.height) return area
  }
  return null
}

function distanceToArea(cx: number, cy: number, area: WorkArea): number {
  const dx = cx < area.x ? area.x - cx : cx > area.x + area.width ? cx - area.x - area.width : 0
  const dy = cy < area.y ? area.y - cy : cy > area.y + area.height ? cy - area.y - area.height : 0
  return dx * dx + dy * dy
}

function nearestDisplay(cx: number, cy: number, displays: WorkArea[]): WorkArea {
  let best = displays[0]
  let bestDistance = distanceToArea(cx, cy, best)
  for (const area of displays.slice(1)) {
    const distance = distanceToArea(cx, cy, area)
    if (distance < bestDistance) {
      best = area
      bestDistance = distance
    }
  }
  return best
}

/** 窗口所在（或最近）显示器的可用区；无显示器时返回 null。 */
export function workAreaOf(position: Point, size: number, displays: WorkArea[]): WorkArea | null {
  if (displays.length === 0) return null
  const cx = position.x + size / 2
  const cy = position.y + size / 2
  return findDisplayContaining(cx, cy, displays) ?? nearestDisplay(cx, cy, displays)
}

function capSpeed(vx: number, vy: number, maxSpeed: number): { vx: number; vy: number } {
  if (maxSpeed <= 0) return { vx: 0, vy: 0 }
  const speed = Math.hypot(vx, vy)
  if (speed <= maxSpeed) return { vx, vy }
  const ratio = maxSpeed / speed
  return { vx: vx * ratio, vy: vy * ratio }
}

/** 默认安全位置：主屏右上内缩；无有效显示器时回退原点。 */
function safePosition(displays: WorkArea[], size: number): Point {
  if (displays.length === 0) return { x: 0, y: 0 }
  return resolveVisiblePosition(null, displays, displays[0], size)
}

/**
 * 物理步进（纯函数）：重力积分、边界夹取、法向反弹/切向摩擦、跨屏切换。
 * 参数语义对齐 dsh-pet shared/physics（gravity/restitution/groundFriction/ceilingBounce/maxThrowSpeed/restNormal/restTangent/maxDt）。
 * 对 NaN/Infinity 输入返回安全位置并归零速度。
 */
export function step(state: PhysicsState, dt: number, displays: WorkArea[]): PhysicsState {
  const areas = (displays ?? []).filter(validWorkArea)
  const size = isFiniteNumber(state.size) && state.size > 0 ? Math.round(state.size) : PET_DEFAULT_SIZE
  const defaults = PET_PHYSICS_DEFAULTS

  if (areas.length === 0) {
    return {
      x: isFiniteNumber(state.x) ? Math.round(state.x) : 0,
      y: isFiniteNumber(state.y) ? Math.round(state.y) : 0,
      vx: 0,
      vy: 0,
      size
    }
  }

  // 任一输入为非有限数：返回安全位置并归零速度（不使用脏数据做积分）
  const inputValid =
    isFiniteNumber(state.x) &&
    isFiniteNumber(state.y) &&
    isFiniteNumber(state.vx) &&
    isFiniteNumber(state.vy)
  if (!inputValid) {
    const safe = safePosition(areas, size)
    return { x: safe.x, y: safe.y, vx: 0, vy: 0, size }
  }

  let x: number = state.x
  let y: number = state.y
  let vx: number = state.vx
  let vy: number = state.vy

  if (!isFiniteNumber(dt) || dt <= 0) {
    return { x: Math.round(x), y: Math.round(y), vx, vy, size }
  }

  const clampedDt = Math.min(dt, defaults.maxDt)
  // 重力加速度（dsh-pet：向下为正）
  vy += defaults.gravity * clampedDt
  x += vx * clampedDt
  y += vy * clampedDt

  const centerX = x + size / 2
  const centerY = y + size / 2
  // 相邻显示器场景下，先按中心点命中的显示器夹取，使高速可跨屏。
  const area = findDisplayContaining(centerX, centerY, areas) ?? nearestDisplay(centerX, centerY, areas)
  const maxX = area.x + Math.max(0, area.width - size)
  const maxY = area.y + Math.max(0, area.height - size)

  let onGround = false
  if (x < area.x) {
    x = area.x
    if (vx < 0) vx = Math.abs(vx) >= defaults.restTangent ? -vx * defaults.restitution : 0
  } else if (x > maxX) {
    x = maxX
    if (vx > 0) vx = Math.abs(vx) >= defaults.restTangent ? -vx * defaults.restitution : 0
  }
  if (y < area.y) {
    y = area.y
    if (vy < 0) {
      vy = defaults.ceilingBounce && Math.abs(vy) >= defaults.restNormal ? -vy * defaults.restitution : 0
    }
  } else if (y > maxY) {
    y = maxY
    if (vy > 0) {
      vy = Math.abs(vy) >= defaults.restNormal ? -vy * defaults.restitution : 0
      onGround = true
    }
  }

  if (onGround) {
    vx *= Math.exp(-defaults.groundFriction * clampedDt)
    if (Math.abs(vx) < defaults.restTangent) vx = 0
    if (Math.abs(vy) < defaults.restNormal) vy = 0
  }

  const capped = capSpeed(vx, vy, defaults.maxSpeed)
  vx = capped.vx
  vy = capped.vy

  return { x: Math.round(x), y: Math.round(y), vx, vy, size }
}
