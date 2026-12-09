import { onMounted, onUnmounted, reactive } from 'vue'
import { todayLocal } from '../../shared/dateWeek'
import type { TodoDTO, TodoListInput, TodoStatus } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'

export type TodoFilter = 'day' | 'open' | 'all'
export type StatusFilter = 'all' | TodoStatus

export interface TodoStoreState {
  filter: TodoFilter
  date: string
  statusFilter: StatusFilter
  items: TodoDTO[]
  loading: boolean
}

export function useTodos(
  initial: { filter?: TodoFilter; date?: string; status?: StatusFilter } = {}
) {
  const state = reactive<TodoStoreState>({
    filter: initial.filter ?? 'day',
    date: initial.date ?? todayLocal(),
    statusFilter: initial.status ?? 'all',
    items: [],
    loading: false
  })

  async function load(): Promise<void> {
    state.loading = true
    try {
      const input: TodoListInput =
        state.filter === 'day'
          ? { filter: 'day', date: state.date }
          : state.filter === 'open'
            ? { filter: 'open' }
            : { filter: 'all', status: state.statusFilter === 'all' ? undefined : state.statusFilter }
      const items = await api.listTodos(input)
      state.items =
        state.filter === 'day' && state.statusFilter !== 'all'
          ? items.filter((item) => item.status === state.statusFilter)
          : items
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
