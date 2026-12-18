import { randomUUID } from 'node:crypto'
import { AppError, ERROR_CODES } from '../../shared/errors'
import {
  parseFireTimes,
  parseWeekdayScope,
  serializeWeekdays,
  validateReminderRuleInput
} from '../../shared/reminderRule'
import type { ReminderRuleDTO, ReminderRuleInput } from '../../shared/types'
import type { ReminderRuleWriteRow, ReminderSettingRow, SettingRepository } from '../repositories/settingRepository'

export class ReminderRuleService {
  constructor(private readonly settings: SettingRepository) {}

  private toDto(row: ReminderSettingRow): ReminderRuleDTO {
    return {
      id: row.id,
      weekdays: parseWeekdayScope(row.weekday_scope),
      startTime: row.start_time,
      endTime: row.end_time,
      fireTimes: parseFireTimes(row.fire_times),
      enabled: row.enabled === 1
    }
  }

  list(): ReminderRuleDTO[] {
    return this.settings.listReminderRuleRows().map((row) => this.toDto(row))
  }

  save(input: ReminderRuleInput): ReminderRuleDTO {
    const validated = validateReminderRuleInput(input)
    if (!validated.ok) {
      throw new AppError(ERROR_CODES.VALIDATION_001, validated.message)
    }
    const value = validated.value

    const rowBase: Omit<ReminderRuleWriteRow, 'id'> = {
      fire_time: value.fireTimes[0] ?? '',
      weekday_scope: serializeWeekdays(value.weekdays),
      fire_times: JSON.stringify(value.fireTimes),
      start_time: value.startTime,
      end_time: value.endTime,
      enabled: value.enabled ? 1 : 0
    }

    const existingId = typeof value.id === 'string' && value.id.length > 0 ? value.id : null
    if (existingId) {
      const existing = this.settings.getReminderSetting(existingId)
      if (!existing || existing.kind !== 'reminder') {
        throw new AppError(ERROR_CODES.NOT_FOUND_001, '提醒规则不存在')
      }
      this.settings.updateReminderRule({ id: existingId, ...rowBase })
      const updated = this.settings.getReminderSetting(existingId)
      return updated ? this.toDto(updated) : this.toDto({ ...existing, ...rowBase })
    }

    const id = randomUUID()
    this.settings.insertReminderRule({ id, ...rowBase })
    const created = this.settings.getReminderSetting(id)
    return created
      ? this.toDto(created)
      : {
          id,
          weekdays: value.weekdays,
          startTime: value.startTime,
          endTime: value.endTime,
          fireTimes: value.fireTimes,
          enabled: value.enabled
        }
  }

  delete(input: { id: string }): { id: string; deleted: true } {
    const changes = this.settings.deleteReminderRule(input.id)
    if (changes === 0) {
      throw new AppError(ERROR_CODES.NOT_FOUND_001, '提醒规则不存在')
    }
    return { id: input.id, deleted: true }
  }
}
