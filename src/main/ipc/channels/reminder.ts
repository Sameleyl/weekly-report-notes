import { handle } from '../handle'
import { validateNoInput } from '../validate'
import type { ReminderPayloadService } from '../../services/reminderPayloadService'

export interface ReminderChannelDeps {
  payloads: ReminderPayloadService
  open: () => void
}

export function registerReminderChannels(deps: ReminderChannelDeps): void {
  handle('reminder:get', validateNoInput, () => deps.payloads.build())
  handle('reminder:open', validateNoInput, () => {
    deps.open()
    return { opened: true as const }
  })
}
