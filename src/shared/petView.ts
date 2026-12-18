/** 浮标指针拖拽/单击判定阈值（像素位移）。 */
export const PET_DRAG_THRESHOLD = 4

export interface PointerPoint {
  screenX: number
  screenY: number
}

export interface PetPointerOptions {
  petSize: number
  threshold?: number
  /** 位移超过阈值后的每次移动回调，坐标为浮标左上角。 */
  move: (position: { x: number; y: number }) => void
  /** 未超过阈值的抬起视为单击。 */
  click: () => void
}

export interface PetPointerTracker {
  down(point: PointerPoint): void
  move(point: PointerPoint): void
  /** 返回本次抬起是否属于拖拽（true=拖拽，false=单击）。 */
  up(): boolean
  isMoved(): boolean
  lastPosition(): { x: number; y: number } | null
}

/**
 * 浮标指针状态机：区分单击展开与拖拽移动（D5）。
 * 纯逻辑、无 DOM 依赖，便于单测覆盖阈值分支。
 */
export function createPetPointerTracker(options: PetPointerOptions): PetPointerTracker {
  const threshold = options.threshold ?? PET_DRAG_THRESHOLD
  let dragging = false
  let moved = false
  let start: PointerPoint | null = null
  let last: { x: number; y: number } | null = null

  const toPosition = (point: PointerPoint) => ({
    x: Math.round(point.screenX - options.petSize / 2),
    y: Math.round(point.screenY - options.petSize / 2)
  })

  return {
    down(point) {
      dragging = true
      moved = false
      start = point
      last = null
    },
    move(point) {
      if (!dragging || !start) return
      const distance = Math.abs(point.screenX - start.screenX) + Math.abs(point.screenY - start.screenY)
      if (distance > threshold) moved = true
      if (!moved) return
      last = toPosition(point)
      options.move(last)
    },
    up() {
      const wasDragged = moved
      dragging = false
      if (!wasDragged) options.click()
      return wasDragged
    },
    isMoved() {
      return moved
    },
    lastPosition() {
      return last
    }
  }
}

/** 浮标圆点：存在未完成待办即点亮。 */
export function hasOpenTodos(items: ReadonlyArray<{ status: string }> | null | undefined): boolean {
  return !!items && items.some((item) => item.status === 'open')
}

export interface PetVisual {
  variant: 'active' | 'idle'
  statusText: string
}

/** 宠物视觉状态派生：有未完成待办为 active，否则 idle。 */
export function resolvePetVisual(hasOpen: boolean): PetVisual {
  return hasOpen
    ? { variant: 'active', statusText: '有未完成待办' }
    : { variant: 'idle', statusText: '没有未完成待办' }
}
