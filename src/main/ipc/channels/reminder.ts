import { handle } from '../handle'
import { validateDeleteReminderRule, validateNoInput, validateSaveReminderRule } from '../validate'
import type { ReminderRuleService } from '../../services/reminderRuleService'

export interface ReminderChannelDeps {
  rules: ReminderRuleService
}

export function registerReminderChannels(deps: ReminderChannelDeps): void {
  handle('reminder:listRules', validateNoInput, () => deps.rules.list())
  handle('reminder:saveRule', validateSaveReminderRule, (input) => deps.rules.save(input))
  handle('reminder:deleteRule', validateDeleteReminderRule, (input) => deps.rules.delete(input))
}
