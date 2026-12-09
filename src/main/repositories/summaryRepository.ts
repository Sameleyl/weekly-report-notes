import { randomUUID } from 'node:crypto'
import type { DB } from '../db/index'
import type { SummaryGenerationType, TodoStatus } from '../../shared/types'

export interface SummaryMainRow {
  id: string
  week_start: string
  week_end: string
  note: string
  generation_type: SummaryGenerationType
  generated_at: number
  updated_at: number
}

export interface SummaryItemRow {
  id: string
  summary_id: string
  todo_id: string
  content: string
  status: TodoStatus
  completed_at: number | null
  sort_order: number
}

export interface SummaryMetaRow extends SummaryMainRow {
  completed_count: number
  unfinished_count: number
}

export interface NewSummaryItem {
  todoId: string
  content: string
  status: TodoStatus
  completedAt: number | null
  sortOrder: number
}

export class SummaryRepository {
  private readonly upsertMainStmt
  private readonly getByWeekStmt
  private readonly getByIdStmt
  private readonly listMainStmt
  private readonly updateNoteStmt
  private readonly deleteItemsStmt
  private readonly insertItemStmt
  private readonly getItemsStmt
  private readonly syncContentStmt
  private readonly deleteItemsByTodoStmt

  constructor(private readonly db: DB) {
    this.upsertMainStmt = db.prepare(
      `INSERT INTO weekly_summary(id, week_start, week_end, note, generation_type, generated_at, updated_at)
       VALUES(@id, @weekStart, @weekEnd, '', @generationType, @now, @now)
       ON CONFLICT(week_start) DO UPDATE SET
         week_end = excluded.week_end,
         generation_type = excluded.generation_type,
         generated_at = excluded.generated_at,
         updated_at = excluded.updated_at`
    )
    this.getByWeekStmt = db.prepare('SELECT * FROM weekly_summary WHERE week_start = ?')
    this.getByIdStmt = db.prepare('SELECT * FROM weekly_summary WHERE id = ?')
    this.listMainStmt = db.prepare(
      `SELECT s.*,
              COALESCE(SUM(CASE WHEN i.status = 'done' THEN 1 ELSE 0 END), 0) AS completed_count,
              COALESCE(SUM(CASE WHEN i.status = 'open' THEN 1 ELSE 0 END), 0) AS unfinished_count
       FROM weekly_summary s
       LEFT JOIN weekly_summary_item i ON i.summary_id = s.id
       GROUP BY s.id
       ORDER BY s.week_start DESC`
    )
    this.updateNoteStmt = db.prepare('UPDATE weekly_summary SET note = ?, updated_at = ? WHERE week_start = ?')
    this.deleteItemsStmt = db.prepare('DELETE FROM weekly_summary_item WHERE summary_id = ?')
    this.insertItemStmt = db.prepare(
      `INSERT INTO weekly_summary_item(id, summary_id, todo_id, content, status, completed_at, sort_order)
       VALUES(?, ?, ?, ?, ?, ?, ?)`
    )
    this.getItemsStmt = db.prepare(
      `SELECT * FROM weekly_summary_item WHERE summary_id = ?
       ORDER BY CASE status WHEN 'done' THEN 0 ELSE 1 END, sort_order ASC`
    )
    this.syncContentStmt = db.prepare('UPDATE weekly_summary_item SET content = ? WHERE todo_id = ?')
    this.deleteItemsByTodoStmt = db.prepare('DELETE FROM weekly_summary_item WHERE todo_id = ?')
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)()
  }

  upsertMain(input: {
    id: string
    weekStart: string
    weekEnd: string
    generationType: SummaryGenerationType
    now: number
  }): void {
    this.upsertMainStmt.run(input)
  }

  getByWeek(weekStart: string): SummaryMainRow | undefined {
    return this.getByWeekStmt.get(weekStart) as SummaryMainRow | undefined
  }

  getById(id: string): SummaryMainRow | undefined {
    return this.getByIdStmt.get(id) as SummaryMainRow | undefined
  }

  listMain(): SummaryMetaRow[] {
    return this.listMainStmt.all() as SummaryMetaRow[]
  }

  updateNote(weekStart: string, note: string, now: number): number {
    return this.updateNoteStmt.run(note, now, weekStart).changes
  }

  replaceItems(summaryId: string, items: NewSummaryItem[]): void {
    this.deleteItemsStmt.run(summaryId)
    for (const item of items) {
      this.insertItemStmt.run(
        randomUUID(),
        summaryId,
        item.todoId,
        item.content,
        item.status,
        item.completedAt,
        item.sortOrder
      )
    }
  }

  getItems(summaryId: string): SummaryItemRow[] {
    return this.getItemsStmt.all(summaryId) as SummaryItemRow[]
  }

  syncItemContentByTodoId(todoId: string, content: string): number {
    return this.syncContentStmt.run(content, todoId).changes
  }

  deleteItemsByTodoId(todoId: string): number {
    return this.deleteItemsByTodoStmt.run(todoId).changes
  }
}
