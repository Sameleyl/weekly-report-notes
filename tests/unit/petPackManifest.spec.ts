import { afterAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }))

import { PetPackCatalog } from '../../src/main/pet/PetPackCatalog'
import { validatePetPackManifest } from '../../src/shared/petPack'

const MANIFEST = {
  id: 'default-fish',
  name: 'dsh-pet 默认鱼',
  version: '0.1.0',
  attribution: 'dsh-pet',
  defaultState: 'idle',
  size: 96,
  hitRegion: { x: 16, y: 16, width: 64, height: 64 },
  states: {
    idle: { animations: [{ id: 'idle', src: 'assets/idle.webm', loop: true }] }
  }
}

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'pet-pack-'))
  tempDirs.push(dir)
  return dir
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

describe('validatePetPackManifest', () => {
  it('合法 manifest 透传', () => {
    expect(validatePetPackManifest(MANIFEST)).not.toBeNull()
  })

  it('缺失/非法字段返回 null', () => {
    expect(validatePetPackManifest(null)).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, id: '' })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, size: 0 })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, defaultState: 'unknown' })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, hitRegion: { x: 0 } })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, states: {} })).toBeNull()
    expect(
      validatePetPackManifest({ ...MANIFEST, states: { idle: { animations: [{ id: '', src: 'a' }] } } })
    ).toBeNull()
  })

  it('支持 alphaMask 命中区与 aspectRatio', () => {
    expect(validatePetPackManifest({ ...MANIFEST, hitRegion: { alphaMask: 'assets/mask.png' } })).not.toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, aspectRatio: 0.5625 })).not.toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, aspectRatio: 0 })).toBeNull()
  })

  it('可选 peek（贴边探头）结构校验', () => {
    const peek = { head: { x: 48, y: 40, radius: 12 }, hand: 'assets/peek-hand.svg' }
    expect(validatePetPackManifest({ ...MANIFEST, peek })).not.toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, peek: { ...peek, hand: '' } })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, peek: { hand: peek.hand } })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, peek: { ...peek, head: { x: 48, y: 40, radius: 0 } } })).toBeNull()
  })

  it('自带宠物包 manifest 合法，且探头的手部图片存在', () => {
    const dir = path.resolve(__dirname, '../../src/renderer/pet-packs/default-fish')
    const manifest = validatePetPackManifest(JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8')))
    expect(manifest?.peek).toBeDefined()
    expect(existsSync(path.join(dir, manifest!.peek!.hand))).toBe(true)
  })

  it('可选 actionGroups 结构校验', () => {
    const withActions = {
      ...MANIFEST,
      actionGroups: [{ group: '小动作', animations: [{ id: '写代码', src: 'assets/action-code.webm' }] }]
    }
    expect(validatePetPackManifest(withActions)).not.toBeNull()
    expect(
      validatePetPackManifest({
        ...MANIFEST,
        actionGroups: [{ group: '小动作', random: true, animations: [{ id: '写代码', src: 'a.webm' }] }]
      })
    ).not.toBeNull()
    expect(
      validatePetPackManifest({
        ...MANIFEST,
        actionGroups: [{ group: '小动作', random: 'yes', animations: [{ id: '写代码', src: 'a.webm' }] }]
      })
    ).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, actionGroups: 'bad' })).toBeNull()
    expect(validatePetPackManifest({ ...MANIFEST, actionGroups: [{ group: '', animations: [] }] })).toBeNull()
  })
})

describe('PetPackCatalog', () => {
  it('目录缺失时返回内置默认项且不抛错', () => {
    const catalog = new PetPackCatalog({ packsDir: path.join(makeTempDir(), 'missing') })
    const packs = catalog.listPacks()
    expect(packs).toEqual([{ id: 'default-fish', name: 'dsh-pet 默认鱼', isDefault: true }])
    expect(catalog.hasPack('default-fish')).toBe(true)
    expect(catalog.hasPack('unknown-pack')).toBe(false)
    expect(catalog.resolveDefault()).toBe('default-fish')
  })

  it('扫描合法 manifest 并忽略损坏目录', () => {
    const root = makeTempDir()
    const validDir = path.join(root, 'default-fish')
    mkdirSync(validDir, { recursive: true })
    writeFileSync(path.join(validDir, 'manifest.json'), JSON.stringify(MANIFEST), 'utf8')

    const brokenDir = path.join(root, 'broken')
    mkdirSync(brokenDir, { recursive: true })
    writeFileSync(path.join(brokenDir, 'manifest.json'), '{bad', 'utf8')

    const invalidDir = path.join(root, 'invalid')
    mkdirSync(invalidDir, { recursive: true })
    writeFileSync(path.join(invalidDir, 'manifest.json'), JSON.stringify({ id: 'invalid' }), 'utf8')

    const catalog = new PetPackCatalog({ packsDir: root })
    const packs = catalog.listPacks()
    expect(packs).toHaveLength(1)
    expect(packs[0]).toEqual({ id: 'default-fish', name: 'dsh-pet 默认鱼', isDefault: true })
    expect(catalog.hasPack('default-fish')).toBe(true)
    expect(catalog.hasPack('broken')).toBe(false)
    expect(catalog.getManifest('default-fish')?.id).toBe('default-fish')
  })
})
