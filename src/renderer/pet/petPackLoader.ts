import type { PetPackAnimation, PetPackManifest, PetPackStateKey } from '../../shared/types'
import { PET_DEFAULT_PACK_ID } from '../../shared/pet'
import { PET_PACK_STATE_KEYS, validatePetPackManifest } from '../../shared/petPack'

export interface LoadedPetPack {
  manifest: PetPackManifest
  resolveAnimation: (stateKey: string) => PetPackAnimation | null
  resolveAssetUrl: (animation: PetPackAnimation) => string
}

/**
 * manifest 由 Vite 在构建期静态打包，避免运行时在 file:// 下 fetch 失败。
 * key 形如 `../pet-packs/default-fish/manifest.json`。
 */
const manifestModules = import.meta.glob('../pet-packs/*/manifest.json', {
  eager: true,
  import: 'default'
}) as Record<string, unknown>

function staticManifest(packId: string): PetPackManifest | null {
  for (const [key, raw] of Object.entries(manifestModules)) {
    const parts = key.split('/')
    const id = parts[parts.length - 2]
    if (id !== packId) continue
    const manifest = validatePetPackManifest(raw)
    if (manifest) return manifest
  }
  return null
}

function packBaseUrl(packId: string): string {
  return new URL(`./pet-packs/${packId}/`, window.location.href).toString()
}

/** 按 stateKey 取动画；未定义回退 manifest.defaultState，再回退 idle。 */
export function pickAnimation(manifest: PetPackManifest, stateKey: string): PetPackAnimation | null {
  const states = manifest.states
  const known = (PET_PACK_STATE_KEYS as readonly string[]).includes(stateKey)
  const key: PetPackStateKey = known ? (stateKey as PetPackStateKey) : manifest.defaultState
  const entry = states[key] ?? states[manifest.defaultState] ?? states.idle
  return entry?.animations?.[0] ?? null
}

/** 从标记 random 的动作分组中随机挑一个动作（可排除上一次动作 id）。 */
export function pickRandomAction(
  manifest: PetPackManifest,
  excludeId?: string | null
): PetPackAnimation | null {
  const pool: PetPackAnimation[] = []
  for (const group of manifest.actionGroups ?? []) {
    if (!group.random) continue
    for (const animation of group.animations) {
      if (!animation.loop) pool.push(animation)
    }
  }
  if (pool.length === 0) return null
  const filtered = excludeId ? pool.filter((item) => item.id !== excludeId) : pool
  const candidates = filtered.length > 0 ? filtered : pool
  return candidates[Math.floor(Math.random() * candidates.length)] ?? null
}

/** 加载宠物包：主包缺失/损坏回退 default-fish，再失败返回 null（渲染占位，不崩溃）。 */
export async function loadPack(packId: string): Promise<LoadedPetPack | null> {
  let manifest = staticManifest(packId)
  if (!manifest && packId !== PET_DEFAULT_PACK_ID) {
    manifest = staticManifest(PET_DEFAULT_PACK_ID)
  }
  if (!manifest) return null
  const base = packBaseUrl(manifest.id)
  return {
    manifest,
    resolveAnimation: (stateKey) => pickAnimation(manifest as PetPackManifest, stateKey),
    resolveAssetUrl: (animation) => new URL(animation.src, base).toString()
  }
}
