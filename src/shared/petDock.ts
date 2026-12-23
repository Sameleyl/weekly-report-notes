import { PET_DEFAULT_SIZE } from './pet'
import type { PetDockEdge, PetPackManifest } from './types'

/**
 * 贴边（主进程与渲染层共用的纯函数）。
 *
 * 宠物窗口比人物大一圈且始终留在屏幕可用区内，因此贴边不移动窗口出屏，
 * 而是在窗口内平移人物，超出窗口的部分自然被裁掉：不会露到相邻显示器，也不会盖住任务栏。
 */

export interface PetOffset {
  x: number
  y: number
}

export interface PetBodyRect {
  x: number
  y: number
  width: number
  height: number
}

interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** 松手时人物离屏幕边缘不超过该距离（DIP）即吸附贴边。 */
export const PET_DOCK_SNAP_DISTANCE = 80
/** 收起时藏到屏幕外的人物比例：用于拖拽时的夹取，以及没有探头素材的宠物包。 */
export const PET_DOCK_HIDDEN_RATIO: Record<PetDockEdge, number> = { left: 0.48, right: 0.55, bottom: 0.4 }

/** 默认宠物包的人物范围（与 default-fish manifest.hitRegion 一致），manifest 不可读时兜底。 */
const DEFAULT_BODY: PetBodyRect = { x: 144, y: 137, width: 173, height: 206 }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)))
}

/** 人物在宠物窗口内的范围；alphaMask 包没有矩形范围，按整个窗口处理。 */
export function petBodyRect(manifest: Pick<PetPackManifest, 'hitRegion' | 'size'> | null, size: number): PetBodyRect {
  const region = manifest?.hitRegion ?? DEFAULT_BODY
  if ('alphaMask' in region) return { x: 0, y: 0, width: size, height: size }
  const scale = size / (manifest?.size ?? PET_DEFAULT_SIZE)
  return {
    x: region.x * scale,
    y: region.y * scale,
    width: region.width * scale,
    height: region.height * scale
  }
}

/** 贴边时人物的平移量：默认身体刚好挨着边缘，tucked 时再藏进去一部分。 */
export function dockOffset(edge: PetDockEdge, body: PetBodyRect, size: number, tucked = false): PetOffset {
  const ratio = tucked ? PET_DOCK_HIDDEN_RATIO[edge] : 0
  if (edge === 'left') return { x: Math.round(-body.x - body.width * ratio), y: 0 }
  if (edge === 'right') return { x: Math.round(size - body.x - body.width * (1 - ratio)), y: 0 }
  return { x: 0, y: Math.round(size - body.y - body.height * (1 - ratio)) }
}

/** 拖拽时窗口已到边、指针仍往外：多出来的位移转成人物平移，最多到收起的程度；顶部不支持。 */
export function clampDragOffset(offset: PetOffset, body: PetBodyRect, size: number): PetOffset {
  return {
    x: clamp(offset.x, dockOffset('left', body, size, true).x, dockOffset('right', body, size, true).x),
    y: clamp(offset.y, 0, dockOffset('bottom', body, size, true).y)
  }
}

/** 松手时判断吸附到哪条边；同时靠近两条边取更近的一条，都不够近返回 null。 */
export function resolveDockEdge(offset: PetOffset, body: PetBodyRect, size: number): PetDockEdge | null {
  const gaps: Array<{ edge: PetDockEdge; gap: number }> = []
  if (offset.x < 0) gaps.push({ edge: 'left', gap: body.x + offset.x })
  if (offset.x > 0) gaps.push({ edge: 'right', gap: size - body.x - body.width - offset.x })
  if (offset.y > 0) gaps.push({ edge: 'bottom', gap: size - body.y - body.height - offset.y })
  const near = gaps.filter((item) => item.gap <= PET_DOCK_SNAP_DISTANCE).sort((a, b) => a.gap - b.gap)
  return near[0]?.edge ?? null
}

/** 贴边时窗口应处的位置：贴住可用区对应边，另一方向保持原位并夹取在可用区内。 */
export function dockedPosition(edge: PetDockEdge, position: PetOffset, area: Area, size: number): PetOffset {
  const maxX = area.x + Math.max(0, area.width - size)
  const maxY = area.y + Math.max(0, area.height - size)
  return {
    x: edge === 'left' ? area.x : edge === 'right' ? maxX : clamp(position.x, area.x, maxX),
    y: edge === 'bottom' ? maxY : clamp(position.y, area.y, maxY)
  }
}

/**
 * 贴边收起时的探头姿势（宠物包提供 peek 素材时使用）：以头部为圆心旋转人物，
 * 身体藏到屏幕外，只有头和两只扒着边缘的手留在屏幕内。长度均为头部半径的倍数。
 */
const PEEK_SIDE = { tilt: 52, reach: 0.72, hands: [-0.7, 0.87] }
const PEEK_BOTTOM = { tilt: 0, reach: 0.68, hands: [-0.82, 0.8] }
/** 偶尔往回躲的距离：侧边只剩一只眼睛，底边只剩头顶和手指。 */
const PEEK_DUCK = 0.45
const PEEK_HAND_WIDTH = 0.425

export interface PetPeekPose {
  /** 人物平移量与旋转角度（度），旋转中心为 origin。 */
  offset: PetOffset
  rotate: number
  origin: PetOffset
  /** 摆好姿势后头部在窗口内的圆形范围。 */
  head: PetOffset & { radius: number }
  /** 往回躲的位移，已换算到旋转后的人物坐标系。 */
  duck: PetOffset
  /** 手扒住边缘的位置；rotate 使手指朝向屏幕内。 */
  hands: Array<PetOffset & { rotate: number }>
  handWidth: number
}

/** 计算探头姿势；宠物包没有 peek 素材时返回 null，由调用方退回 dockOffset 的收起方式。 */
export function peekPose(
  edge: PetDockEdge,
  manifest: Pick<PetPackManifest, 'peek' | 'size'> | null,
  size: number
): PetPeekPose | null {
  if (!manifest?.peek) return null
  const scale = size / manifest.size
  const origin = { x: manifest.peek.head.x * scale, y: manifest.peek.head.y * scale }
  const radius = manifest.peek.head.radius * scale
  const { tilt, reach, hands } = edge === 'bottom' ? PEEK_BOTTOM : PEEK_SIDE
  const rotate = edge === 'right' ? -tilt : tilt
  const head = {
    x: edge === 'left' ? reach * radius : edge === 'right' ? size - reach * radius : origin.x,
    y: edge === 'bottom' ? size - reach * radius : origin.y,
    radius
  }
  const outward = { x: edge === 'left' ? -1 : edge === 'right' ? 1 : 0, y: edge === 'bottom' ? 1 : 0 }
  const angle = (-rotate * Math.PI) / 180
  const duck = PEEK_DUCK * radius
  return {
    offset: { x: head.x - origin.x, y: head.y - origin.y },
    rotate,
    origin,
    head,
    duck: {
      x: (outward.x * Math.cos(angle) - outward.y * Math.sin(angle)) * duck,
      y: (outward.x * Math.sin(angle) + outward.y * Math.cos(angle)) * duck
    },
    hands: hands.map((along) =>
      edge === 'bottom'
        ? { x: head.x + along * radius, y: size, rotate: 0 }
        : { x: edge === 'left' ? 0 : size, y: head.y + along * radius, rotate: edge === 'left' ? 90 : -90 }
    ),
    handWidth: PEEK_HAND_WIDTH * radius
  }
}
