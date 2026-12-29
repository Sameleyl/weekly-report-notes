import type { DB } from '../db/index'
import type { TodoDTO, TodoStatus } from '../../shared/types'

interface TodoRow {
  id: string
  content: string
  status: TodoStatus
  todo_date: string
  created_at: number
  updated_at: number
  completed_at: number | null
}

function toDto(row: TodoRow): TodoDTO {
  return {
    id: row.id,
    content: row.content,
    status: row.status,
    todoDate: row.todo_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at
  }
}

export class TodoRepository {
  private readonly insertStmt
  private readonly getByIdStmt
  private readonly listByDateStmt
  private readonly listOpenBeforeStmt
  private readonly listByRangeStmt
  private readonly listCompletedBetweenStmt
  private readonly listAllStmt
  private readonly listAllByStatusStmt
  private readonly updateContentStmt
  private readonly setStatusStmt
  private readonly deleteStmt

  constructor(private readonly db: DB) {
    this.insertStmt = db.prepare(
      `INSERT INTO todo(id, content, status, todo_date, created_at, updated_at, completed_at)
       VALUES(@id, @content, 'open', @todoDate, @now, @now, NULL)`
    )
    this.getByIdStmt = db.prepare('SELECT * FROM todo WHERE id = ?')
    this.listByDateStmt = db.prepare(
      'SELECT * FROM todo WHERE todo_date = ? ORDER BY status ASC, created_at DESC'
    )
    this.listOpenBeforeStmt = db.prepare(
      `SELECT * FROM todo WHERE status = 'open' AND todo_date < ?
       ORDER BY todo_date ASC, created_at ASC`
    )
    this.listByRangeStmt = db.prepare(
      'SELECT * FROM todo WHERE todo_date >= ? AND todo_date <= ? ORDER BY todo_date ASC, created_at ASC'
    )
    this.listCompletedBetweenStmt = db.prepare(
      `SELECT * FROM todo WHERE status = 'done' AND completed_at >= ? AND completed_at < ?`
    )
    this.listAllStmt = db.prepare('SELECT * FROM todo ORDER BY todo_date DESC, created_at DESC')
    this.listAllByStatusStmt = db.prepare('SELECT * FROM todo WHERE status = ? ORDER BY todo_date DESC, created_at DESC')
    this.updateContentStmt = db.prepare('UPDATE todo SET content = ?, updated_at = ? WHERE id = ?')
    this.setStatusStmt = db.prepare('UPDATE todo SET status = ?, completed_at = ?, updated_at = ? WHERE id = ?')
    this.deleteStmt = db.prepare('DELETE FROM todo WHERE id = ?')
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)()
  }

  insert(input: { id: string; content: string; todoDate: string; now: number }): void {
    this.insertStmt.run(input)
  }

  getById(id: string): TodoDTO | undefined {
    const row = this.getByIdStmt.get(id) as TodoRow | undefined
    return row ? toDto(row) : undefined
  }

  listByDate(date: string): TodoDTO[] {
    return (this.listByDateStmt.all(date) as TodoRow[]).map(toDto)
  }

  listOpenBefore(date: string): TodoDTO[] {
    return (this.listOpenBeforeStmt.all(date) as TodoRow[]).map(toDto)
  }

  listByDateRange(start: string, end: string): TodoDTO[] {
    return (this.listByRangeStmt.all(start, end) as TodoRow[]).map(toDto)
  }

  /** 按实际完成时间查询，startInclusive/endExclusive 是本机日历的时间区间。 */
  listCompletedBetween(startInclusive: number, endExclusive: number): TodoDTO[] {
    return (this.listCompletedBetweenStmt.all(startInclusive, endExclusive) as TodoRow[]).map(toDto)
  }

  listAll(status?: TodoStatus): TodoDTO[] {
    const rows = status ? (this.listAllByStatusStmt.all(status) as TodoRow[]) : (this.listAllStmt.all() as TodoRow[])
    return rows.map(toDto)
  }

  updateContent(id: string, content: string, now: number): number {
    return this.updateContentStmt.run(content, now, id).changes
  }

  setStatus(id: string, status: TodoStatus, completedAt: number | null, now: number): number {
    return this.setStatusStmt.run(status, completedAt, now, id).changes
  }

  delete(id: string): number {
    return this.deleteStmt.run(id).changes
  }
}
