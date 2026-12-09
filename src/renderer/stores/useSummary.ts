import { onMounted, onUnmounted, reactive } from 'vue'
import { addDays, currentWeekStart, isMonday, todayLocal } from '../../shared/dateWeek'
import type { SummaryMetaDTO, WeeklySummaryDTO } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'
import { toast } from '../api/toast'

export function useSummary(initialWeekStart?: string) {
  const state = reactive({
    weekStart: initialWeekStart ?? currentWeekStart(),
    summary: null as WeeklySummaryDTO | null,
    todoDates: {} as Record<string, string>,
    loading: false,
    generating: false,
    savingNote: false,
    noteDraft: '',
    mondayTip: false
  })

  async function load(): Promise<void> {
    state.loading = true
    try {
      const [summary, allTodos] = await Promise.all([
        api.getSummary({ weekStart: state.weekStart }),
        api.listTodos({ filter: 'all' })
      ])
      state.summary = summary
      const dateMap: Record<string, string> = {}
      for (const todo of allTodos) dateMap[todo.id] = todo.todoDate
      state.todoDates = dateMap
      state.noteDraft = state.summary?.note ?? ''
    } catch (error) {
      reportError(error)
    } finally {
      state.loading = false
    }
  }

  async function generate(): Promise<void> {
    state.generating = true
    try {
      state.summary = await api.generateSummary({ weekStart: state.weekStart })
      state.noteDraft = state.summary.note
      toast.success('已生成当周汇总')
    } catch (error) {
      reportError(error)
    } finally {
      state.generating = false
    }
  }

  async function saveNote(): Promise<void> {
    if (!state.summary) return
    if (state.noteDraft.length > 2000) {
      toast.error('备注不能超过 2000 字')
      return
    }
    state.savingNote = true
    try {
      state.summary = await api.updateSummaryNote({ weekStart: state.weekStart, note: state.noteDraft })
      toast.success('备注已保存')
    } catch (error) {
      reportError(error)
    } finally {
      state.savingNote = false
    }
  }

  async function copy(): Promise<void> {
    try {
      await api.copySummary(state.weekStart)
      toast.success('已复制到剪贴板')
    } catch (error) {
      reportError(error)
    }
  }

  async function checkMondayTip(): Promise<void> {
    if (!isMonday(todayLocal())) return
    try {
      const previousWeek = addDays(currentWeekStart(), -7)
      const list = await api.listSummaries()
      state.mondayTip = !list.some((item) => item.weekStart === previousWeek)
    } catch (error) {
      reportError(error)
    }
  }

  function setWeekStart(weekStart: string): void {
    state.weekStart = weekStart
    void load()
  }

  let refreshTimer: number | undefined
  let unsubscribe: (() => void) | undefined

  function scheduleReload(payload: unknown): void {
    const weekStart = (payload as { weekStart?: string } | null)?.weekStart
    if (weekStart && weekStart !== state.weekStart) return
    if (refreshTimer) window.clearTimeout(refreshTimer)
    refreshTimer = window.setTimeout(() => {
      void load()
    }, 100)
  }

  onMounted(() => {
    void load()
    void checkMondayTip()
    unsubscribe = subscribe('summary:changed', scheduleReload)
  })

  onUnmounted(() => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    unsubscribe?.()
  })

  return { state, load, generate, saveNote, copy, checkMondayTip, setWeekStart }
}

export function useSummaryHistory() {
  const state = reactive({
    items: [] as SummaryMetaDTO[],
    loading: false
  })

  async function load(): Promise<void> {
    state.loading = true
    try {
      state.items = await api.listSummaries()
    } catch (error) {
      reportError(error)
    } finally {
      state.loading = false
    }
  }

  let refreshTimer: number | undefined
  let unsubscribe: (() => void) | undefined

  onMounted(() => {
    void load()
    unsubscribe = subscribe('summary:changed', () => {
      if (refreshTimer) window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => {
        void load()
      }, 100)
    })
  })

  onUnmounted(() => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    unsubscribe?.()
  })

  return { state, load }
}
