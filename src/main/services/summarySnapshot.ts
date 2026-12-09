import type { TodoDTO } from '../../shared/types'
import type { NewSummaryItem } from '../repositories/summaryRepository'

/** 生成周快照项：done 按 completed_at ASC，open 按 created_at ASC；仅纳入当周（周一至周五）。 */
export function buildSummaryItems(todos: TodoDTO[], weekStart: string, weekEnd: string): NewSummaryItem[] {
  const within = todos.filter((todo) => todo.todoDate >= weekStart && todo.todoDate <= weekEnd)
  const done = within
    .filter((todo) => todo.status === 'done')
    .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0) || a.createdAt - b.createdAt)
  const open = within
    .filter((todo) => todo.status === 'open')
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))

  return [
    ...done.map((todo, index) => ({
      todoId: todo.id,
      content: todo.content,
      status: 'done' as const,
      completedAt: todo.completedAt,
      sortOrder: index
    })),
    ...open.map((todo, index) => ({
      todoId: todo.id,
      content: todo.content,
      status: 'open' as const,
      completedAt: null,
      sortOrder: index
    }))
  ]
}
