import type { DB } from '../db'
import type { AgentWorkLogDTO, AgentDailyDraftDTO } from '../../shared/types'

const columns = 'id, report_date AS date, source, project, content, created_at AS createdAt'

export class AgentWorkRepository {
  constructor(private readonly db: DB) {}

  append(row: AgentWorkLogDTO): { log: AgentWorkLogDTO; inserted: boolean } {
    return this.db.transaction(() => {
      const existing = this.db.prepare(`SELECT ${columns} FROM agent_work_log WHERE report_date = ? AND source = ? AND project = ? AND content = ?`)
        .get(row.date, row.source, row.project, row.content) as AgentWorkLogDTO | undefined
      if (existing) return { log: existing, inserted: false }
      const { count } = this.db.prepare('SELECT count(*) AS count FROM agent_work_log WHERE report_date = ?').get(row.date) as { count: number }
      if (count >= 100) throw new Error('当日 Agent 工作记录已达 100 条，请合并整理后再添加')
      this.db.prepare('INSERT INTO agent_work_log VALUES(@id, @date, @source, @project, @content, @createdAt)').run(row)
      return { log: row, inserted: true }
    })()
  }

  listRange(startDate: string, endDate: string): AgentWorkLogDTO[] {
    return this.db.prepare(`SELECT ${columns} FROM agent_work_log WHERE report_date BETWEEN ? AND ? ORDER BY report_date, created_at, id`)
      .all(startDate, endDate) as AgentWorkLogDTO[]
  }

  listAll(): AgentWorkLogDTO[] {
    return this.db.prepare(`SELECT ${columns} FROM agent_work_log ORDER BY report_date, created_at, id`).all() as AgentWorkLogDTO[]
  }

  remove(date: string, id: string): boolean {
    return this.db.prepare('DELETE FROM agent_work_log WHERE report_date = ? AND id = ?').run(date, id).changes > 0
  }

  getDraft(date: string): AgentDailyDraftDTO | null {
    return (this.db.prepare('SELECT report_date AS date, content, revision, updated_at AS updatedAt FROM agent_daily_draft WHERE report_date = ?')
      .get(date) as AgentDailyDraftDTO | undefined) ?? null
  }

  saveDraft(row: AgentDailyDraftDTO): void {
    this.db.prepare(`INSERT INTO agent_daily_draft VALUES(@date, @content, @revision, @updatedAt)
      ON CONFLICT(report_date) DO UPDATE SET content = excluded.content, revision = excluded.revision, updated_at = excluded.updated_at`).run(row)
  }
}
