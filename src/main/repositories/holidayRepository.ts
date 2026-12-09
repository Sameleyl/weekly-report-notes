import type { DB } from '../db/index'
import type { HolidayDay } from '../utils/holidayDataset'

export class HolidayRepository {
  private readonly deleteByYearSourceStmt
  private readonly upsertStmt
  private readonly listYearStmt
  private readonly listAllDatesStmt
  private readonly listYearsStmt

  constructor(private readonly db: DB) {
    this.deleteByYearSourceStmt = db.prepare('DELETE FROM holiday WHERE year = ? AND source = ?')
    this.upsertStmt = db.prepare(
      `INSERT INTO holiday(date, name, year, source, imported_at) VALUES(?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         name = excluded.name,
         year = excluded.year,
         source = excluded.source,
         imported_at = excluded.imported_at`
    )
    this.listYearStmt = db.prepare('SELECT date, name FROM holiday WHERE year = ? ORDER BY date ASC')
    this.listAllDatesStmt = db.prepare('SELECT date FROM holiday')
    this.listYearsStmt = db.prepare('SELECT DISTINCT year FROM holiday ORDER BY year ASC')
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)()
  }

  /** 整年 upsert；replaceSource 指定时先删除该来源的旧数据（用于内置数据整体刷新）。 */
  upsertYear(year: number, days: HolidayDay[], source: string, now: number, replaceSource?: string): number {
    if (replaceSource) this.deleteByYearSourceStmt.run(year, replaceSource)
    for (const day of days) {
      this.upsertStmt.run(day.date, day.name, year, source, now)
    }
    return days.length
  }

  listYear(year: number): { date: string; name: string }[] {
    return this.listYearStmt.all(year) as { date: string; name: string }[]
  }

  listAllDates(): string[] {
    return (this.listAllDatesStmt.all() as { date: string }[]).map((row) => row.date)
  }

  listYears(): number[] {
    return (this.listYearsStmt.all() as { year: number }[]).map((row) => row.year)
  }
}
