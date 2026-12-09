import type { SettingsDTO } from '../../../shared/types'
import { handle } from '../handle'
import { validateNoInput, validateSetEnabled } from '../validate'

export interface SettingsChannelDeps {
  getSettings: () => SettingsDTO
  setAutoLaunch: (enabled: boolean) => { enabled: boolean; effective: boolean }
  setRemindersEnabled: (enabled: boolean) => { enabled: boolean }
  quit: () => void
}

export function registerSettingsChannels(deps: SettingsChannelDeps): void {
  handle('settings:get', validateNoInput, () => deps.getSettings())
  handle('settings:setAutoLaunch', validateSetEnabled, (input) => deps.setAutoLaunch(input.enabled))
  handle('settings:setRemindersEnabled', validateSetEnabled, (input) => deps.setRemindersEnabled(input.enabled))
  handle('settings:quit', validateNoInput, () => {
    setTimeout(() => deps.quit(), 50)
    return { accepted: true as const }
  })
}
