import { handle } from '../handle'
import { validateHolidayImport, validateHolidayList } from '../validate'
import type { HolidayService } from '../../services/holidayService'

export function registerHolidayChannels(holidays: HolidayService): void {
  handle('holiday:list', validateHolidayList, (input) => ({
    year: input.year,
    days: holidays.listYear(input.year)
  }))
  handle('holiday:import', validateHolidayImport, (input) => holidays.importJson(input.jsonText))
}
