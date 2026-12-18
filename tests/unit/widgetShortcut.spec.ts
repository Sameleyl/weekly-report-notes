import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_WIDGET_SHORTCUT } from '../../src/shared/shortcut'
import { WidgetShortcutManager } from '../../src/main/system/widgetShortcut'

class FakeSettings {
  store = new Map<string, string>()
  get(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null
  }
  set(key: string, value: string): void {
    this.store.set(key, value)
  }
}

function createHarness(options: { registerResult?: boolean | ((accelerator: string) => boolean) } = {}) {
  const settings = new FakeSettings()
  const events: string[] = []
  const trigger = vi.fn()
  const warn = vi.fn()
  const registerResult = options.registerResult ?? true
  let registered = false
  const register = vi.fn((accelerator: string, callback: () => void) => {
    events.push(`register:${accelerator}`)
    if (callback === trigger) {
      // 实际回调在 onTrigger 上，下面通过参数传入
    }
    const ok = typeof registerResult === 'function' ? registerResult(accelerator) : registerResult
    if (ok) registered = true
    return ok
  })
  const unregister = vi.fn((accelerator: string) => {
    events.push(`unregister:${accelerator}`)
  })
  const manager = new WidgetShortcutManager({
    settings,
    register,
    unregister,
    onTrigger: trigger,
    log: { warn }
  })
  return { settings, manager, register, unregister, trigger, warn, events, isRegisteredGlobally: () => registered }
}

describe('WidgetShortcutManager（先注册新键、失败保留旧键）', () => {
  it('init：缺省使用默认快捷键注册成功', () => {
    const { manager, register, trigger, settings } = createHarness()
    expect(manager.getConfigured()).toBe(DEFAULT_WIDGET_SHORTCUT)
    const result = manager.init()
    expect(result).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: true })
    expect(register).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledWith(DEFAULT_WIDGET_SHORTCUT, trigger)
    expect(manager.getActive()).toBe(DEFAULT_WIDGET_SHORTCUT)
    expect(manager.isRegistered()).toBe(true)
    expect(settings.get('widget_shortcut')).toBeNull()
  })

  it('init：配置为空串（已清除）不注册且视为已生效', () => {
    const { manager, register, settings } = createHarness()
    settings.set('widget_shortcut', '')
    const result = manager.init()
    expect(result).toEqual({ accelerator: '', registered: true })
    expect(register).not.toHaveBeenCalled()
    expect(manager.getConfigured()).toBe('')
    expect(manager.getActive()).toBeNull()
    expect(manager.isRegistered()).toBe(true)
  })

  it('init：配置非空但启动注册失败：warn、active=null、isRegistered=false、不改写配置', () => {
    const { manager, register, warn, settings } = createHarness({
      registerResult: (accelerator) => accelerator !== 'CommandOrControl+Alt+Q'
    })
    settings.set('widget_shortcut', 'CommandOrControl+Alt+Q')
    const result = manager.init()
    expect(result).toEqual({ accelerator: 'CommandOrControl+Alt+Q', registered: false })
    expect(register).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('register widget shortcut failed', {
      accelerator: 'CommandOrControl+Alt+Q'
    })
    expect(manager.getActive()).toBeNull()
    expect(manager.isRegistered()).toBe(false)
    expect(settings.get('widget_shortcut')).toBe('CommandOrControl+Alt+Q')
  })

  it('apply 成功：先 register(new) 再 unregister(old)，随后持久化新键', () => {
    const { manager, register, unregister, settings, events } = createHarness()
    manager.init()
    events.length = 0
    register.mockClear()
    unregister.mockClear()

    const result = manager.apply('CommandOrControl+Alt+Q')
    expect(result).toEqual({ accelerator: 'CommandOrControl+Alt+Q', registered: true })
    expect(events).toEqual(['register:CommandOrControl+Alt+Q', 'unregister:CommandOrControl+Alt+W'])
    expect(register).toHaveBeenCalledTimes(1)
    expect(unregister).toHaveBeenCalledTimes(1)
    expect(unregister).toHaveBeenCalledWith(DEFAULT_WIDGET_SHORTCUT)
    expect(settings.get('widget_shortcut')).toBe('CommandOrControl+Alt+Q')
    expect(manager.getActive()).toBe('CommandOrControl+Alt+Q')
    expect(manager.isRegistered()).toBe(true)
  })

  it('apply 失败：不注销旧键、不写配置，返回原生效键且 registered=false', () => {
    const { manager, register, unregister, settings, events } = createHarness({
      registerResult: (accelerator) => accelerator !== 'CommandOrControl+Alt+Q'
    })
    manager.init()
    events.length = 0
    register.mockClear()
    unregister.mockClear()

    const result = manager.apply('CommandOrControl+Alt+Q')
    expect(result).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: false })
    expect(events).toEqual(['register:CommandOrControl+Alt+Q'])
    expect(unregister).not.toHaveBeenCalled()
    expect(settings.get('widget_shortcut')).toBeNull()
    expect(manager.getActive()).toBe(DEFAULT_WIDGET_SHORTCUT)
    expect(manager.getConfigured()).toBe(DEFAULT_WIDGET_SHORTCUT)
    expect(manager.isRegistered()).toBe(true)
  })

  it('apply 注册抛异常同样视为失败并保留旧键', () => {
    const settings = new FakeSettings()
    const unregister = vi.fn()
    const manager = new WidgetShortcutManager({
      settings,
      register: () => {
        if (manager.getActive() !== null) throw new Error('occupied')
        return true
      },
      unregister,
      onTrigger: () => undefined,
      log: { warn: () => undefined }
    })
    manager.init()
    const result = manager.apply('CommandOrControl+Alt+Q')
    expect(result).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: false })
    expect(unregister).not.toHaveBeenCalled()
    expect(settings.get('widget_shortcut')).toBeNull()
  })

  it('apply 相同键短路：不注册不注销', () => {
    const { manager, register, unregister } = createHarness()
    manager.init()
    register.mockClear()
    unregister.mockClear()

    const result = manager.apply(DEFAULT_WIDGET_SHORTCUT)
    expect(result).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: true })
    expect(register).not.toHaveBeenCalled()
    expect(unregister).not.toHaveBeenCalled()
    expect(manager.isRegistered()).toBe(true)
  })

  it('apply 空串清除：注销活动键、持久化空串、active=null', () => {
    const { manager, register, unregister, settings } = createHarness()
    manager.init()
    register.mockClear()
    unregister.mockClear()

    const result = manager.apply('')
    expect(result).toEqual({ accelerator: '', registered: true })
    expect(unregister).toHaveBeenCalledWith(DEFAULT_WIDGET_SHORTCUT)
    expect(settings.get('widget_shortcut')).toBe('')
    expect(manager.getConfigured()).toBe('')
    expect(manager.getActive()).toBeNull()
    expect(manager.isRegistered()).toBe(true)
  })

  it('恢复默认：apply(DEFAULT_WIDGET_SHORTCUT) 切换回默认键', () => {
    const { manager, register, unregister, settings } = createHarness()
    manager.init()
    manager.apply('CommandOrControl+Alt+Q')
    register.mockClear()
    unregister.mockClear()

    const result = manager.apply(DEFAULT_WIDGET_SHORTCUT)
    expect(result).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: true })
    expect(register).toHaveBeenCalledWith(DEFAULT_WIDGET_SHORTCUT, expect.any(Function))
    expect(unregister).toHaveBeenCalledWith('CommandOrControl+Alt+Q')
    expect(settings.get('widget_shortcut')).toBe(DEFAULT_WIDGET_SHORTCUT)
    expect(manager.getActive()).toBe(DEFAULT_WIDGET_SHORTCUT)
  })

  it('启动注册失败后可重新 apply 新键成功', () => {
    const { manager, settings } = createHarness({
      registerResult: (accelerator) => accelerator === 'CommandOrControl+Alt+Q'
    })
    settings.set('widget_shortcut', DEFAULT_WIDGET_SHORTCUT)
    expect(manager.init()).toEqual({ accelerator: DEFAULT_WIDGET_SHORTCUT, registered: false })
    expect(manager.getActive()).toBeNull()

    const result = manager.apply('CommandOrControl+Alt+Q')
    expect(result).toEqual({ accelerator: 'CommandOrControl+Alt+Q', registered: true })
    expect(settings.get('widget_shortcut')).toBe('CommandOrControl+Alt+Q')
    expect(manager.getActive()).toBe('CommandOrControl+Alt+Q')
    expect(manager.isRegistered()).toBe(true)
  })
})
