import { handle } from '../handle'
import { validateDeleteReminderRule, validateNoInput, validateSaveReminderRule } from '../validate'
import type { ReminderPayloadService } from '../../services/reminderPayloadService'
import type { ReminderRuleService } from '../../services/reminderRuleService'

export interface ReminderChannelDeps {
  payloads: ReminderPayloadService
  open: () => void
  rules: ReminderRuleService
}

export function registerReminderChannels(deps: ReminderChannelDeps): void {
  handle('reminder:get', validateNoInput, () => deps.payloads.build())
  handle('reminder:open', validateNoInput, () => {
    deps.open()
    return { opened: true as const }
  })
  handle('reminder:listRules', validateNoInput, () => deps.rules.list())
  handle('reminder:saveRule', validateSaveReminderRule, (input) => deps.rules.save(input))
  handle('reminder:deleteRule', validateDeleteReminderRule, (input) => deps.rules.delete(input))
}
