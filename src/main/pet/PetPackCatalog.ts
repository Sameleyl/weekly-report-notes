import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { PetPackManifest, PetPackOptionDTO } from '../../shared/types'
import { PET_DEFAULT_PACK_ID, PET_DEFAULT_PACK_NAME } from '../../shared/pet'
import { validatePetPackManifest } from '../../shared/petPack'
import { logger } from '../utils/logger'

export interface PetPackCatalogOptions {
  /** 宠物包根目录；缺省 `path.join(__dirname, '../renderer/pet-packs')`。 */
  packsDir?: string
}

/**
 * 宠物包目录：仅扫描并校验 `manifest.json`（不读取素材二进制、不依赖渲染层）。
 * 提供可选包清单与默认回退；目录缺失/损坏时仍返回内置默认项。
 */
export class PetPackCatalog {
  private readonly packsDir: string
  private manifests: PetPackManifest[] | null = null

  constructor(options: PetPackCatalogOptions = {}) {
    this.packsDir = options.packsDir ?? path.join(__dirname, '../renderer/pet-packs')
  }

  private builtinDefault(): PetPackOptionDTO {
    return { id: PET_DEFAULT_PACK_ID, name: PET_DEFAULT_PACK_NAME, isDefault: true }
  }

  private loadManifests(): PetPackManifest[] {
    if (this.manifests) return this.manifests
    const found: PetPackManifest[] = []
    try {
      for (const name of readdirSync(this.packsDir)) {
        const dir = path.join(this.packsDir, name)
        try {
          if (!statSync(dir).isDirectory()) continue
          const manifestPath = path.join(dir, 'manifest.json')
          const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown
          const manifest = validatePetPackManifest(parsed)
          if (manifest) {
            found.push(manifest)
          } else {
            logger.warn('pet pack manifest invalid, skipped', { pack: name })
          }
        } catch {
          logger.warn('pet pack manifest missing or unreadable, skipped', { pack: name })
        }
      }
    } catch (error) {
      logger.warn('pet packs directory unreadable, fallback to default', {
        dir: this.packsDir,
        message: error instanceof Error ? error.message : String(error)
      })
    }
    this.manifests = found
    return found
  }

  listPacks(): PetPackOptionDTO[] {
    const manifests = this.loadManifests()
    if (manifests.length === 0) return [this.builtinDefault()]
    const options = manifests.map((manifest) => ({
      id: manifest.id,
      name: manifest.name,
      ...(manifest.id === PET_DEFAULT_PACK_ID ? { isDefault: true } : {})
    }))
    if (!options.some((item) => item.id === PET_DEFAULT_PACK_ID)) {
      return [this.builtinDefault(), ...options]
    }
    return options
  }

  hasPack(id: string): boolean {
    if (!id) return false
    if (id === PET_DEFAULT_PACK_ID) return true
    return this.listPacks().some((item) => item.id === id)
  }

  getManifest(id: string): PetPackManifest | null {
    if (!id) return null
    return this.loadManifests().find((manifest) => manifest.id === id) ?? null
  }

  resolveDefault(): string {
    return PET_DEFAULT_PACK_ID
  }
}
