import { DEFAULT_WIDGET_SHORTCUT } from '../../shared/shortcut'
import type { SettingRepository } from '../repositories/settingRepository'
import { logger } from '../utils/logger'

const SHORTCUT_SETTING_KEY = 'widget_shortcut'

export interface WidgetShortcutResult {
  accelerator: string
  registered: boolean
}

export interface WidgetShortcutDeps {
  settings: Pick<SettingRepository, 'get' | 'set'>
  register: (accelerator: string, callback: () => void) => boolean
  unregister: (accelerator: string) => void
  onTrigger: () => void
  log?: { warn: (message: string, meta?: unknown) => void }
}

/**
 * 全局唤出快捷键管理（D1 / R1）：
 * - apply 严格“先注册新键、成功后再注销旧键”，注册失败时保留旧键且不写配置；
 * - 空串表示清除（注销活动键、持久化 ''）；
 * - 与 Electron globalShortcut 解耦，可注入假实现单测。
 */
export class WidgetShortcutManager {
  private active: string | null = null

  constructor(private readonly deps: WidgetShortcutDeps) {}

  /** 存储的配置值；缺省回退默认快捷键，`''` 视为用户已清除（不回退）。 */
  getConfigured(): string {
    const stored = this.deps.settings.get(SHORTCUT_SETTING_KEY)
    return stored ?? DEFAULT_WIDGET_SHORTCUT
  }

  getActive(): string | null {
    return this.active
  }

  /** 配置为空视为 true；否则活动键与配置键一致才算已生效。 */
  isRegistered(): boolean {
    const configured = this.getConfigured()
    if (configured === '') return true
    return this.active === configured
  }

  /** 启动读取配置并尝试注册；失败仅记 warn、active=null、不改写配置。 */
  init(): WidgetShortcutResult {
    const configured = this.getConfigured()
    if (configured === '') {
      this.active = null
      return { accelerator: '', registered: true }
    }
    if (this.tryRegister(configured)) {
      this.active = configured
      return { accelerator: configured, registered: true }
    }
    this.active = null
    this.warn('register widget shortcut failed', { accelerator: configured })
    return { accelerator: configured, registered: false }
  }

  /** 修改 / 清除 / 恢复默认共用入口。 */
  apply(requested: string): WidgetShortcutResult {
    if (requested === '') {
      if (this.active) this.tryUnregister(this.active)
      this.deps.settings.set(SHORTCUT_SETTING_KEY, '')
      this.active = null
      return { accelerator: '', registered: true }
    }

    if (requested === this.active) {
      return { accelerator: requested, registered: true }
    }

    if (!this.tryRegister(requested)) {
      // 注册失败：不注销旧键、不写配置，返回原生效键。
      return { accelerator: this.active ?? '', registered: false }
    }

    if (this.active && this.active !== requested) {
      this.tryUnregister(this.active)
    }
    this.deps.settings.set(SHORTCUT_SETTING_KEY, requested)
    this.active = requested
    return { accelerator: requested, registered: true }
  }

  private tryRegister(accelerator: string): boolean {
    try {
      return this.deps.register(accelerator, this.deps.onTrigger)
    } catch {
      return false
    }
  }

  private tryUnregister(accelerator: string): void {
    try {
      this.deps.unregister(accelerator)
    } catch {
      // 注销失败不阻断流程
    }
  }

  private warn(message: string, meta?: unknown): void {
    const log = this.deps.log ?? logger
    log.warn(message, meta)
  }
}
