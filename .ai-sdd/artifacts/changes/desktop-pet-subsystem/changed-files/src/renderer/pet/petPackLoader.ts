import type { PetPackAnimation, PetPackManifest, PetPackStateKey } from '../../shared/types'
import { validatePetPackManifest } from '../../shared/petPack'
import { PET_DEFAULT_PACK_ID } from '../../shared/pet'
import { PET_PACK_STATE_KEYS } from '../../shared/petPack'

export interface LoadedPetPack {
  manifest: PetPackManifest
  resolveAnimation: (stateKey: string) => PetPackAnimation | null
  resolveAssetUrl: (animation: PetPackAnimation) => string
}

function packBaseUrl(packId: string): string {
  return new URL(`./pet-packs/${packId}/`, window.location.href).toString()
}

async function fetchManifest(packId: string): Promise<PetPackManifest | null> {
  try {
    const url = new URL('manifest.json', packBaseUrl(packId)).toString()
    const response = await fetch(url)
    if (!response.ok) return null
    const raw = (await response.json()) as unknown
    return validatePetPackManifest(raw)
  } catch {
    return null
  }
}

/** 按 stateKey 取动画；未定义回退 manifest.defaultState，再回退 idle。 */
export function pickAnimation(manifest: PetPackManifest, stateKey: string): PetPackAnimation | null {
  const states = manifest.states
  const known = (PET_PACK_STATE_KEYS as readonly string[]).includes(stateKey)
  const key: PetPackStateKey = known ? (stateKey as PetPackStateKey) : manifest.defaultState
  const entry = states[key] ?? states[manifest.defaultState] ?? states.idle
  return entry?.animations?.[0] ?? null
}

/** 加载宠物包：主包失败回退 default-fish，再失败返回 null（渲染占位，不崩溃）。 */
export async function loadPack(packId: string): Promise<LoadedPetPack | null> {
  let manifest = await fetchManifest(packId)
  if (!manifest && packId !== PET_DEFAULT_PACK_ID) {
    manifest = await fetchManifest(PET_DEFAULT_PACK_ID)
  }
  if (!manifest) return null
  const base = packBaseUrl(manifest.id)
  return {
    manifest,
    resolveAnimation: (stateKey) => pickAnimation(manifest as PetPackManifest, stateKey),
    resolveAssetUrl: (animation) => new URL(animation.src, base).toString()
  }
}
