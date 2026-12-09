import fs from 'node:fs'
import type { DB } from './index'
import { HolidayRepository } from '../repositories/holidayRepository'
import { SettingRepository } from '../repositories/settingRepository'
import { parseHolidayDataset } from '../utils/holidayDataset'

export interface BuiltinImportResult {
  status: 'imported' | 'skipped' | 'invalid' | 'missing'
  imported: number
  version: number | null
  message?: string
}

/** 启动导入内置节假日：内置版本高于库内版本时整年 upsert（source=builtin）。 */
export function importBuiltinHolidays(db: DB, filePath: string): BuiltinImportResult {
  if (!fs.existsSync(filePath)) {
    return { status: 'missing', imported: 0, version: null, message: `未找到内置节假日文件：${filePath}` }
  }
  let dataset
  try {
    dataset = parseHolidayDataset(fs.readFileSync(filePath, 'utf8'))
  } catch (error) {
    return { status: 'invalid', imported: 0, version: null, message: (error as Error).message }
  }
  const settings = new SettingRepository(db)
  const currentVersion = Number(settings.get('holiday_dataset_version') || 0)
  if (dataset.version <= currentVersion) {
    return { status: 'skipped', imported: 0, version: dataset.version }
  }
  const holidays = new HolidayRepository(db)
  const now = Date.now()
  let imported = 0
  const run = db.transaction(() => {
    for (const yearData of dataset.years) {
      imported += holidays.upsertYear(yearData.year, yearData.days, 'builtin', now, 'builtin')
    }
    settings.set('holiday_dataset_version', String(dataset.version), now)
  })
  run()
  return { status: 'imported', imported, version: dataset.version }
}
