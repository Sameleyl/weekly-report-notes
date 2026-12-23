import { onMounted, reactive } from 'vue'
import type { ReminderRuleDTO, ReminderRuleInput, SettingsDTO } from '../../shared/types'
import { api, AppError, errorCodeOf, reportError } from '../api/desktop'
import { toast } from '../api/toast'

// 设置页与其子组件共享同一份状态，避免重复加载与状态漂移。
const state = reactive({
  settings: null as SettingsDTO | null,
  loading: false,
  holidayLoading: false,
  savingAutoLaunch: false,
  savingReminders: false,
  savingShortcut: false,
  savingPetPack: false,
  savingBubbleMode: false,
  importing: false,
  reminderRules: [] as ReminderRuleDTO[],
  savingRule: false,
  ruleError: null as string | null,
  holidays: {} as Record<number, { date: string; name: string }[]>
})

async function load(): Promise<void> {
  state.loading = true
  try {
    const [settingsResult, rulesResult] = await Promise.allSettled([
      api.getSettings(),
      api.listReminderRules()
    ])
    if (settingsResult.status === 'fulfilled') {
      state.settings = settingsResult.value
    } else {
      reportError(settingsResult.reason)
    }
    if (rulesResult.status === 'fulfilled') {
      state.reminderRules = rulesResult.value
      state.ruleError = null
    } else {
      state.ruleError =
        rulesResult.reason instanceof AppError ? rulesResult.reason.message : '提醒规则加载失败，请重试'
      reportError(rulesResult.reason)
    }
    if (state.settings) await loadHolidays()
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

async function loadReminderRules(): Promise<void> {
  try {
    state.reminderRules = await api.listReminderRules()
    state.ruleError = null
  } catch (error) {
    state.ruleError = error instanceof AppError ? error.message : '提醒规则加载失败，请重试'
    reportError(error)
  }
}

async function saveReminderRule(input: ReminderRuleInput): Promise<{ ok: boolean; message?: string }> {
  state.savingRule = true
  try {
    await api.saveReminderRule(input)
    state.ruleError = null
    toast.success('提醒规则已保存')
    await loadReminderRules()
    return { ok: true }
  } catch (error) {
    const message = error instanceof AppError ? error.message : '保存失败，请重试'
    state.ruleError = message
    reportError(error)
    return { ok: false, message }
  } finally {
    state.savingRule = false
  }
}

async function deleteReminderRule(id: string): Promise<boolean> {
  state.savingRule = true
  try {
    await api.deleteReminderRule(id)
    state.ruleError = null
    toast.success('规则已删除')
    await loadReminderRules()
    return true
  } catch (error) {
    reportError(error)
    if (errorCodeOf(error) === 'ERR_NOT_FOUND_001') await loadReminderRules()
    return false
  } finally {
    state.savingRule = false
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

async function setWidgetShortcut(accelerator: string): Promise<{ registered: boolean }> {
  state.savingShortcut = true
  try {
    const result = await api.setWidgetShortcut(accelerator)
    if (state.settings) {
      state.settings.widgetShortcut = result.accelerator
      state.settings.widgetShortcutRegistered = result.registered
    }
    if (!result.registered) {
      toast.error('快捷键注册失败，可能已被其他程序占用，原快捷键保持不变')
    }
    return { registered: result.registered }
  } catch (error) {
    reportError(error)
    await load()
    return { registered: false }
  } finally {
    state.savingShortcut = false
  }
}

async function setPetPack(packId: string): Promise<void> {
  state.savingPetPack = true
  try {
    const result = await api.setPetPack(packId)
    if (state.settings) state.settings.petPackId = result.packId
    toast.success('宠物包已切换')
  } catch (error) {
    reportError(error)
    await load()
  } finally {
    state.savingPetPack = false
  }
}

async function setPetBubbleMode(mode: 'always' | 'occasional'): Promise<void> {
  state.savingBubbleMode = true
  try {
    const result = await api.setPetBubbleMode(mode)
    if (state.settings) state.settings.petBubbleMode = result.mode
    toast.success('气泡模式已更新')
  } catch (error) {
    reportError(error)
    await load()
  } finally {
    state.savingBubbleMode = false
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

export function useSettingsStore() {
  return {
    state,
    load,
    loadHolidays,
    loadReminderRules,
    saveReminderRule,
    deleteReminderRule,
    setAutoLaunch,
    setRemindersEnabled,
    setWidgetShortcut,
    setPetPack,
    setPetBubbleMode,
    importHolidays,
    quit
  }
}

export function useSettings() {
  onMounted(() => {
    if (!state.loading) void load()
  })
  return useSettingsStore()
}
