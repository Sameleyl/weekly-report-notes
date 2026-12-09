import { handle } from '../handle'
import { validateReminderGetPayload } from '../validate'
import type { ReminderPayloadService } from '../../services/reminderPayloadService'

export function registerReminderChannels(reminders: ReminderPayloadService): void {
  handle('reminder:getPayload', validateReminderGetPayload, (input) => reminders.build(input.date))
}
