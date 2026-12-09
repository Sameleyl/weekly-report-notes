import { onMounted, reactive } from 'vue'
import type { SettingsDTO } from '../../shared/types'
import { api, AppError, reportError } from '../api/desktop'
import { toast } from '../api/toast'

export function useSettings() {
  const state = reactive({
    settings: null as SettingsDTO | null,
    loading: false,
    holidayLoading: false,
    savingAutoLaunch: false,
    savingReminders: false,
    importing: false,
    holidays: {} as Record<number, { date: string; name: string }[]>
  })

  async function load(): Promise<void> {
    state.loading = true
    try {
      state.settings = await api.getSettings()
      await loadHolidays()
    } catch (error) {
      reportError(error)
    } finally {
      state.loading = false
    }
  }

  async function loadHolidays(): Promise<void> {
    if (!state.settings) return
    state.holidayLoading = true
    try {
      const map: Record<number, { date: string; name: string }[]> = {}
      for (const year of state.settings.holidayYears) {
        map[year] = (await api.listHolidays({ year })).days
      }
      state.holidays = map
    } catch (error) {
      reportError(error)
    } finally {
      state.holidayLoading = false
    }
  }

  async function setAutoLaunch(enabled: boolean): Promise<void> {
    state.savingAutoLaunch = true
    try {
      const result = await api.setAutoLaunch(enabled)
      if (state.settings) state.settings.autoLaunch = result.effective
      if (result.effective !== enabled) toast.error('开机自启未生效，请稍后重试')
    } catch (error) {
      reportError(error)
      await load()
    } finally {
      state.savingAutoLaunch = false
    }
  }

  async function setRemindersEnabled(enabled: boolean): Promise<void> {
    state.savingReminders = true
    try {
      await api.setRemindersEnabled(enabled)
      if (state.settings) state.settings.remindersEnabled = enabled
    } catch (error) {
      reportError(error)
      await load()
    } finally {
      state.savingReminders = false
    }
  }

  async function importHolidays(jsonText: string): Promise<{ ok: boolean; message: string }> {
    state.importing = true
    try {
      const result = await api.importHolidays({ jsonText })
      const message = `已导入 ${result.imported} 条（${result.years.join('、')}）`
      toast.success(message)
      await load()
      return { ok: true, message }
    } catch (error) {
      reportError(error)
      return { ok: false, message: error instanceof AppError ? error.message : '导入失败，请检查文件格式' }
    } finally {
      state.importing = false
    }
  }

  async function quit(): Promise<void> {
    try {
      await api.quitApp()
    } catch (error) {
      reportError(error)
    }
  }

  onMounted(() => {
    void load()
  })

  return { state, load, loadHolidays, setAutoLaunch, setRemindersEnabled, importHolidays, quit }
}
