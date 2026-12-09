import { AppError, ERROR_CODES } from '../../shared/errors'
import { isValidDateString, todayLocal } from '../../shared/dateWeek'
import type { ReminderPayloadDTO } from '../../shared/types'
import type { TodoRepository } from '../repositories/todoRepository'
import type { HolidayService } from './holidayService'

export class ReminderPayloadService {
  constructor(
    private readonly todos: TodoRepository,
    private readonly holidays: HolidayService
  ) {}

  build(date: string = todayLocal()): ReminderPayloadDTO {
    if (!isValidDateString(date)) {
      throw new AppError(ERROR_CODES.VALIDATION_001, 'date 必须为 YYYY-MM-DD')
    }
    return {
      date,
      todayNew: this.todos.listByDate(date),
      openItems: this.todos.listOpenBefore(date),
      isNonWorkday: this.holidays.isNonWorkday(date)
    }
  }
}
