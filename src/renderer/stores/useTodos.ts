import { onMounted, onUnmounted, reactive } from 'vue'
import { todayLocal } from '../../shared/dateWeek'
import type { TodoDTO, TodoListInput, TodoStatus } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'

export type TodoFilter = 'day' | 'open' | 'all'
export type StatusFilter = 'all' | TodoStatus
export type RangeKind = 'today' | '24h' | '7d' | '14d' | '30d' | 'all' | 'custom'

export interface TodoStoreState {
  filter: TodoFilter
  date: string
  statusFilter: StatusFilter
  rangeKind: RangeKind
  customStart: string
  customEnd: string
  followNow: boolean
  items: TodoDTO[]
  loading: boolean
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function localDateTime(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`
}

export function useTodos(
  initial: { filter?: TodoFilter; date?: string; status?: StatusFilter } = {}
) {
  const now = new Date()
  const state = reactive<TodoStoreState>({
    filter: initial.filter ?? 'day',
    date: initial.date ?? todayLocal(),
    statusFilter: initial.status ?? 'all',
    rangeKind: 'today',
    customStart: `${todayLocal()}T00:00`,
    customEnd: localDateTime(now),
    followNow: false,
    items: [],
    loading: false
  })

  function inRange(item: TodoDTO, current: number): boolean {
    switch (state.rangeKind) {
      case 'all':
        return true
      case 'today':
        return item.todoDate === todayLocal()
      case '24h':
        return item.createdAt >= current - 86_400_000
      case '7d':
        return item.createdAt >= current - 7 * 86_400_000
      case '14d':
        return item.createdAt >= current - 14 * 86_400_000
      case '30d':
        return item.createdAt >= current - 30 * 86_400_000
      case 'custom': {
        const start = state.customStart ? new Date(state.customStart).getTime() : Number.NaN
        const end = state.followNow
          ? current
          : state.customEnd
            ? new Date(state.customEnd).getTime()
            : Number.NaN
        if (Number.isFinite(start) && item.createdAt < start) return false
        if (Number.isFinite(end) && item.createdAt > end) return false
        return true
      }
      default:
        return true
    }
  }

  async function load(): Promise<void> {
    state.loading = true
    try {
      const input: TodoListInput =
        state.filter === 'day'
          ? { filter: 'day', date: state.date }
          : state.filter === 'open'
            ? { filter: 'open' }
            : { filter: 'all' }
      const items = await api.listTodos(input)
      const current = Date.now()
      state.items = items.filter((item) => {
        if (state.statusFilter !== 'all' && item.status !== state.statusFilter) return false
        if (state.filter === 'all' && !inRange(item, current)) return false
        return true
      })
    } catch (error) {
      reportError(error)
    } finally {
      state.loading = false
    }
  }

  async function create(content: string, date?: string): Promise<boolean> {
    try {
      await api.createTodo({ content, todoDate: date })
      await load()
      return true
    } catch (error) {
      reportError(error)
      return false
    }
  }

  async function update(id: string, content: string): Promise<boolean> {
    try {
      await api.updateTodo({ id, content })
      await load()
      return true
    } catch (error) {
      reportError(error)
      return false
    }
  }

  async function remove(id: string): Promise<boolean> {
    try {
      await api.deleteTodo({ id })
      await load()
      return true
    } catch (error) {
      reportError(error)
      return false
    }
  }

  async function toggle(todo: TodoDTO): Promise<void> {
    try {
      await api.setTodoStatus({ id: todo.id, completed: todo.status === 'open' })
      await load()
    } catch (error) {
      reportError(error)
    }
  }

  let refreshTimer: number | undefined
  let unsubscribe: (() => void) | undefined

  function scheduleReload(): void {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    refreshTimer = window.setTimeout(() => {
      void load()
    }, 100)
  }

  onMounted(() => {
    void load()
    unsubscribe = subscribe('todo:changed', scheduleReload)
  })

  onUnmounted(() => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    unsubscribe?.()
  })

  return { state, load, create, update, remove, toggle }
}
