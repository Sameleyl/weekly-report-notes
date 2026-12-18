import { isWeekend } from '../../shared/dateWeek'
import { parseHolidayDataset } from '../utils/holidayDataset'
import type { HolidayRepository } from '../repositories/holidayRepository'
import type { SettingRepository } from '../repositories/settingRepository'

export class HolidayService {
  private holidaySet = new Set<string>()

  constructor(
    private readonly holidays: HolidayRepository,
    private readonly settings: SettingRepository
  ) {
    this.refresh()
  }

  refresh(): void {
    this.holidaySet = new Set(this.holidays.listAllDates())
  }

  isNonWorkday(date: string): boolean {
    return isWeekend(date) || this.holidaySet.has(date)
  }

  /** 仅判断法定节假日（不包含普通周末），供调度规则一票否决提醒使用。 */
  isLegalHoliday(date: string): boolean {
    return this.holidaySet.has(date)
  }

  listYear(year: number): { date: string; name: string }[] {
    return this.holidays.listYear(year)
  }

  getCoveredYears(): number[] {
    return this.holidays.listYears()
  }

  /** 导入节假日 JSON：结构非法抛 ERR_PARSE_001 且不落库；成功后立即刷新缓存。 */
  importJson(text: string): { imported: number; years: number[] } {
    const dataset = parseHolidayDataset(text)
    const now = Date.now()
    let imported = 0
    this.holidays.transaction(() => {
      for (const yearData of dataset.years) {
        imported += this.holidays.upsertYear(yearData.year, yearData.days, 'import', now)
      }
      this.settings.set('holiday_dataset_version', String(dataset.version), now)
    })
    this.refresh()
    return { imported, years: dataset.years.map((item) => item.year) }
  }
}
