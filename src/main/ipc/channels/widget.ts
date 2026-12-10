import { handle } from '../handle'
import { validateNoInput, validateWidgetState } from '../validate'
import type { WidgetStateDTO, WidgetStatePatch } from '../../../shared/types'
import { showMainWindow } from '../../windows/mainWindow'

export interface WidgetChannelDeps {
  getState: () => WidgetStateDTO
  setState: (patch: WidgetStatePatch) => WidgetStateDTO
}

export function registerWidgetChannels(deps: WidgetChannelDeps): void {
  handle('widget:getState', validateNoInput, () => deps.getState())
  handle('widget:setState', validateWidgetState, (input) => deps.setState(input))
  handle('widget:openMain', validateNoInput, () => {
    showMainWindow()
    return { opened: true as const }
  })
}
