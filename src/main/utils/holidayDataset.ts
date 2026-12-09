import { AppError, ERROR_CODES } from '../../shared/errors'
import { isValidDateString, parseDateParts } from '../../shared/dateWeek'

export interface HolidayDay {
  date: string
  name: string
}

export interface HolidayYearData {
  year: number
  days: HolidayDay[]
}

export interface HolidayDataset {
  version: number
  years: HolidayYearData[]
}

function fail(message: string): never {
  throw new AppError(ERROR_CODES.PARSE_001, message)
}

export function validateHolidayDataset(raw: unknown): HolidayDataset {
  if (!raw || typeof raw !== 'object') fail('节假日数据不是对象')
  const data = raw as Partial<HolidayDataset>
  if (!Number.isInteger(data.version) || (data.version as number) <= 0) fail('version 非法（需为正整数）')
  if (!Array.isArray(data.years) || data.years.length === 0) fail('years 不能为空')

  const seen = new Set<string>()
  const years: HolidayYearData[] = []
  for (const yearEntry of data.years) {
    if (!yearEntry || !Number.isInteger(yearEntry.year)) fail('year 非法')
    if (yearEntry.year < 2000 || yearEntry.year > 2100) fail(`year 超出范围（2000–2100）：${yearEntry.year}`)
    if (!Array.isArray(yearEntry.days) || yearEntry.days.length === 0) fail(`${yearEntry.year} 年条目为空`)
    const days: HolidayDay[] = []
    for (const day of yearEntry.days) {
      if (!day || typeof day.date !== 'string' || !isValidDateString(day.date)) fail(`非法日期：${String(day?.date)}`)
      const parts = parseDateParts(day.date)
      if (!parts || parts.year !== yearEntry.year) fail(`日期与年份不一致：${day.date}`)
      if (typeof day.name !== 'string' || !day.name.trim()) fail(`缺少节假日名称：${day.date}`)
      if (seen.has(day.date)) fail(`日期重复：${day.date}`)
      seen.add(day.date)
      days.push({ date: day.date, name: day.name.trim() })
    }
    days.sort((a, b) => a.date.localeCompare(b.date))
    years.push({ year: yearEntry.year, days })
  }
  years.sort((a, b) => a.year - b.year)
  return { version: data.version as number, years }
}

export function parseHolidayDataset(text: string): HolidayDataset {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (error) {
    fail(`JSON 解析失败：${(error as Error).message}`)
  }
  return validateHolidayDataset(raw)
}
