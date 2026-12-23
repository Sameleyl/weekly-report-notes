import type { DB } from '../db/index'
import type { DailyReportDTO } from '../../shared/types'

interface DailyReportRow {
  report_date: string
  content: string
  created_at: number
  updated_at: number
}

function toDto(row: DailyReportRow): DailyReportDTO {
  return {
    date: row.report_date,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class DailyReportRepository {
  private readonly getStmt
  private readonly upsertStmt
  private readonly deleteStmt
  private readonly listRangeStmt
  private readonly listAllStmt

  constructor(private readonly db: DB) {
    this.getStmt = db.prepare('SELECT * FROM daily_report WHERE report_date = ?')
    this.upsertStmt = db.prepare(
      `INSERT INTO daily_report(report_date, content, created_at, updated_at)
       VALUES(@date, @content, @now, @now)
       ON CONFLICT(report_date) DO UPDATE SET
         content = excluded.content,
         updated_at = excluded.updated_at`
    )
    this.deleteStmt = db.prepare('DELETE FROM daily_report WHERE report_date = ?')
    this.listRangeStmt = db.prepare(
      'SELECT * FROM daily_report WHERE report_date >= ? AND report_date <= ? ORDER BY report_date ASC'
    )
    this.listAllStmt = db.prepare('SELECT * FROM daily_report ORDER BY report_date ASC')
  }

  get(date: string): DailyReportDTO | undefined {
    const row = this.getStmt.get(date) as DailyReportRow | undefined
    return row ? toDto(row) : undefined
  }

  upsert(input: { date: string; content: string; now: number }): void {
    this.upsertStmt.run(input)
  }

  delete(date: string): number {
    return this.deleteStmt.run(date).changes
  }

  listRange(startDate: string, endDate: string): DailyReportDTO[] {
    return (this.listRangeStmt.all(startDate, endDate) as DailyReportRow[]).map(toDto)
  }

  listAll(): DailyReportDTO[] {
    return (this.listAllStmt.all() as DailyReportRow[]).map(toDto)
  }
}
