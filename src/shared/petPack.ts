import type { PetPackManifest } from './types'

export const PET_PACK_STATE_KEYS = ['idle', 'focus', 'celebrate', 'alert', 'sleep'] as const
const VALID_STATE_KEYS = new Set<string>(PET_PACK_STATE_KEYS)

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function isValidHitRegion(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const obj = value as Record<string, unknown>
  if (typeof obj.alphaMask === 'string' && obj.alphaMask.trim()) return true
  return (
    isFiniteNumber(obj.x) &&
    isFiniteNumber(obj.y) &&
    isFiniteNumber(obj.width) &&
    isFiniteNumber(obj.height) &&
    obj.width > 0 &&
    obj.height > 0
  )
}

/** 校验宠物包 manifest 必填字段（contracts §3.2）；不合法返回 null。 */
export function validatePetPackManifest(raw: unknown): PetPackManifest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null
  if (typeof obj.version !== 'string' || !obj.version.trim()) return null
  if (typeof obj.attribution !== 'string') return null
  if (typeof obj.defaultState !== 'string' || !VALID_STATE_KEYS.has(obj.defaultState)) return null
  if (!isFiniteNumber(obj.size) || obj.size <= 0) return null
  if (obj.aspectRatio !== undefined && (!isFiniteNumber(obj.aspectRatio) || obj.aspectRatio <= 0)) return null
  if (!isValidHitRegion(obj.hitRegion)) return null
  if (!obj.states || typeof obj.states !== 'object' || Array.isArray(obj.states)) return null
  const states = obj.states as Record<string, unknown>
  const stateKeys = Object.keys(states)
  if (stateKeys.length === 0) return null
  for (const key of stateKeys) {
    if (!VALID_STATE_KEYS.has(key)) return null
    const entry = states[key] as Record<string, unknown> | undefined
    if (!entry || !Array.isArray(entry.animations)) return null
    for (const animation of entry.animations) {
      if (!animation || typeof animation !== 'object') return null
      const anim = animation as Record<string, unknown>
      if (typeof anim.id !== 'string' || !anim.id.trim()) return null
      if (typeof anim.src !== 'string' || !anim.src.trim()) return null
      if (anim.next !== undefined && typeof anim.next !== 'string') return null
      if (anim.loop !== undefined && typeof anim.loop !== 'boolean') return null
    }
  }
  return raw as PetPackManifest
}
