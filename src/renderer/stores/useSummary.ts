import { onMounted, onUnmounted, reactive } from 'vue'
import { addDays, currentWeekStart, isMonday, todayLocal } from '../../shared/dateWeek'
import type { SummaryMetaDTO, WeeklySummaryDTO } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'
import { toast } from '../api/toast'

export function useSummary(initialWeekStart?: string) {
  const state = reactive({
    weekStart: initialWeekStart ?? currentWeekStart(),
    summary: null as WeeklySummaryDTO | null,
    loading: false,
    mondayTip: false
  })

  async function load(): Promise<void> {
    state.loading = true
    try {
      state.summary = await api.getSummary({ weekStart: state.weekStart })
    } catch (error) {
      reportError(error)
    } finally {
      state.loading = false
    }
  }

  async function copy(date?: string): Promise<void> {
    try {
      await api.copySummary(state.weekStart, date)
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
  const unsubscribes: Array<() => void> = []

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
    unsubscribes.push(subscribe('summary:changed', scheduleReload))
    unsubscribes.push(subscribe('dailyReport:changed', scheduleReload))
  })

  onUnmounted(() => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    unsubscribes.forEach((off) => off())
  })

  return { state, load, copy, checkMondayTip, setWeekStart }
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
