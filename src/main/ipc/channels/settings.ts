import type { SettingsDTO } from '../../../shared/types'
import { handle } from '../handle'
import { validateNoInput, validateSetEnabled, validateWidgetShortcut } from '../validate'

export interface SettingsChannelDeps {
  getSettings: () => SettingsDTO
  setAutoLaunch: (enabled: boolean) => { enabled: boolean; effective: boolean }
  setRemindersEnabled: (enabled: boolean) => { enabled: boolean }
  setWidgetShortcut: (accelerator: string) => { accelerator: string; registered: boolean }
  quit: () => void
}

export function registerSettingsChannels(deps: SettingsChannelDeps): void {
  handle('settings:get', validateNoInput, () => deps.getSettings())
  handle('settings:setAutoLaunch', validateSetEnabled, (input) => deps.setAutoLaunch(input.enabled))
  handle('settings:setRemindersEnabled', validateSetEnabled, (input) => deps.setRemindersEnabled(input.enabled))
  handle('settings:setWidgetShortcut', validateWidgetShortcut, (input) => deps.setWidgetShortcut(input.accelerator))
  handle('settings:quit', validateNoInput, () => {
    setTimeout(() => deps.quit(), 50)
    return { accepted: true as const }
  })
}
