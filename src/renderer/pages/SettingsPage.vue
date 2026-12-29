<template>
  <section class="settings-wrap">
    <div class="page-intro">
      <div>
        <p class="eyebrow">偏好与数据</p>
        <h2>设置</h2>
        <p>设置只影响这台设备。待办提醒规则可按需配置；周五汇总口径固定。</p>
      </div>
    </div>

    <div v-if="store.state.loading" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <template v-else-if="settings">
      <section class="settings-group">
        <div class="settings-group-title">
          <h2>启动与提醒</h2>
          <p>让工具适时出现，而不是持续打扰。</p>
        </div>
        <div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>开机自动启动</strong>
              <span>登录 Windows 后在后台待命（默认开启）</span>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="settings.autoLaunch"
                :disabled="store.state.savingAutoLaunch"
                aria-label="开机自动启动"
                @change="onAutoLaunch"
              />
              <span class="switch-track"></span>
            </label>
          </div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>待办提醒</strong>
              <span>总开关关闭后，待办提醒与周五自动汇总都暂停</span>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="settings.remindersEnabled"
                :disabled="store.state.savingReminders"
                aria-label="待办提醒总开关"
                @change="onReminders"
              />
              <span class="switch-track"></span>
            </label>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <McpSettingsSection />
      </section>

      <section class="settings-group">
        <ReminderRulesSection />
      </section>

      <section class="settings-group">
        <div class="settings-group-title">
          <h2>桌面宠物</h2>
          <p>选择宠物外观与气泡展示节奏。</p>
        </div>
        <div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>宠物包</strong>
              <span>本期仅内置默认宠物包，机制支持后续扩展</span>
            </div>
            <select
              class="pet-pack-select"
              :value="settings.petPackId"
              :disabled="store.state.savingPetPack"
              aria-label="宠物包"
              @change="onPetPack"
            >
              <option v-for="pack in settings.petPacks" :key="pack.id" :value="pack.id">
                {{ pack.name }}
              </option>
            </select>
          </div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>气泡频繁提示模式</strong>
              <span>开启后新增/完成待办都会弹出气泡；关闭后仅逾期、提醒等重要变化才提示。气泡会自动消失，不会常驻。</span>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                :checked="settings.petBubbleMode === 'always'"
                :disabled="store.state.savingBubbleMode"
                aria-label="气泡常驻模式"
                @change="onBubbleMode"
              />
              <span class="switch-track"></span>
            </label>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">
          <h2>桌面宠物快捷键</h2>
          <p>用一组快捷键随时显示或隐藏桌面宠物。</p>
        </div>
        <div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>显示/隐藏桌面宠物快捷键</strong>
              <span>按下即切换桌面宠物显示/隐藏</span>
            </div>
            <div class="shortcut-controls">
              <code class="path-value">{{ shortcutLabel }}</code>
              <button
                class="btn"
                type="button"
                :disabled="store.state.savingShortcut"
                @click="startRecording"
              >
                {{ recording ? '按下组合键…' : '修改' }}
              </button>
              <button
                v-if="settings.widgetShortcut !== DEFAULT_WIDGET_SHORTCUT || !settings.widgetShortcutRegistered"
                class="btn btn-quiet"
                type="button"
                :disabled="store.state.savingShortcut || recording"
                @click="restoreDefault"
              >
                恢复默认
              </button>
              <button
                v-if="settings.widgetShortcut"
                class="btn btn-quiet"
                type="button"
                :disabled="store.state.savingShortcut || recording"
                @click="clearShortcut"
              >
                清除
              </button>
            </div>
          </div>
          <div class="shortcut-feedback">
            <p v-if="settings.widgetShortcut && !settings.widgetShortcutRegistered" class="field-error" role="alert">
              快捷键注册失败（可能被其他程序占用），请重新录制或恢复默认
            </p>
            <p v-else-if="!settings.widgetShortcut" class="field-help">
              未设置快捷键；仍可单击宠物或托盘显示宠物。
            </p>
            <p v-if="recording" class="import-message shortcut-guide" role="status">
              请按下包含 Ctrl / Alt / Shift / Win 中至少一个修饰键的组合键，按 Esc 取消
            </p>
            <p v-if="recording && recordHint" class="field-error" role="alert">{{ recordHint }}</p>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">
          <h2>周汇总</h2>
          <p>每日日报由自己填写，周报根据历史日报自动汇总。</p>
        </div>
        <div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>自动生成时间</strong>
              <span>周一至周五的每日日报纳入周汇总；周五自动刷新并归档</span>
            </div>
            <span class="summary-fixed">
              <AppIcon name="calendar-check-2" size="sm" />每周五 16:30
            </span>
          </div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>法定节假日</strong>
              <span>周末与法定节假日不提醒、不生成汇总</span>
            </div>
            <div class="import-control">
              <input
                id="holiday-file"
                class="sr-only"
                type="file"
                accept=".json,application/json"
                :disabled="store.state.importing"
                @change="onImportFile"
              />
              <label class="btn" for="holiday-file">
                <AppIcon name="upload" size="sm" />
                {{ store.state.importing ? '导入中…' : '导入节假日 JSON' }}
              </label>
              <span class="tag tag-teal">已覆盖 {{ yearsLabel }}</span>
              <p v-if="importMessage" class="import-message" :class="{ 'is-error': importMessage.error }" role="status">
                {{ importMessage.text }}
              </p>
              <p v-else class="import-message">
                {{ currentYearMissing ? '节假日数据未覆盖本年，提醒将按工作日执行；可导入最新 JSON。' : '首版内置 2026、2027 年数据，可导入更新。' }}
              </p>
              <div style="display: flex; gap: 6px; flex-wrap: wrap">
                <span v-for="(days, year) in store.state.holidays" :key="year" class="tag">
                  {{ year }} 年 · {{ days.length }} 天
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="settings-group">
        <div class="settings-group-title">
          <h2>数据与版本</h2>
          <p>本地保存，边界清晰可见。</p>
        </div>
        <div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>数据位置</strong>
              <span>SQLite 单文件与节假日配置</span>
            </div>
            <code class="path-value">{{ settings.dbPath }}</code>
          </div>
          <div class="setting-row">
            <div class="setting-copy">
              <strong>当前版本</strong>
              <span>数据本机保存，不连接外部服务</span>
            </div>
            <span class="tag">{{ settings.appVersion }}</span>
          </div>
        </div>
      </section>

      <section class="settings-danger">
        <div>
          <h2>退出应用</h2>
          <p>退出会同时停止后台提醒；点击窗口关闭仅最小化到托盘。开机自启设置不会被关闭。</p>
        </div>
        <button class="btn btn-danger" type="button" @click="onQuit">
          <AppIcon name="log-out" size="sm" />退出应用
        </button>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { DEFAULT_WIDGET_SHORTCUT } from '../../shared/shortcut'
import { toast } from '../api/toast'
import AppIcon from '../components/AppIcon.vue'
import McpSettingsSection from '../components/McpSettingsSection.vue'
import ReminderRulesSection from '../components/ReminderRulesSection.vue'
import { useSettings } from '../stores/useSettings'

const store = useSettings()
const settings = computed(() => store.state.settings)
const importMessage = ref<{ error: boolean; text: string } | null>(null)
const recording = ref(false)
const recordHint = ref('')

const MODIFIER_LABELS: Record<string, string> = {
  CommandOrControl: 'Ctrl',
  Control: 'Ctrl',
  CmdOrCtrl: 'Ctrl',
  Command: 'Cmd',
  Cmd: 'Cmd',
  Alt: 'Alt',
  Option: 'Alt',
  Shift: 'Shift',
  Super: 'Win',
  Meta: 'Win'
}
const SPECIAL_KEYS: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Home: 'Home',
  End: 'End',
  Insert: 'Insert',
  Delete: 'Delete',
  Backspace: 'Backspace',
  Enter: 'Enter',
  Tab: 'Tab'
}

const shortcutLabel = computed(() => {
  const accelerator = settings.value?.widgetShortcut ?? ''
  if (!accelerator) return '未设置'
  return accelerator
    .split('+')
    .map((part) => MODIFIER_LABELS[part] ?? SPECIAL_KEYS[part] ?? part)
    .join(' + ')
})

const currentYear = new Date().getFullYear()
const currentYearMissing = computed(
  () => !!settings.value && !settings.value.holidayYears.includes(currentYear)
)
const yearsLabel = computed(() => settings.value?.holidayYears.join('、') || '（无）')

function onAutoLaunch(event: Event): void {
  void store.setAutoLaunch((event.target as HTMLInputElement).checked)
}

function onReminders(event: Event): void {
  void store.setRemindersEnabled((event.target as HTMLInputElement).checked)
}

function onPetPack(event: Event): void {
  void store.setPetPack((event.target as HTMLSelectElement).value)
}

function onBubbleMode(event: Event): void {
  void store.setPetBubbleMode((event.target as HTMLInputElement).checked ? 'always' : 'occasional')
}

function acceleratorFromEvent(event: KeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return null
  const parts: string[] = []
  if (event.ctrlKey) parts.push('CommandOrControl')
  if (event.altKey) parts.push('Alt')
  if (event.shiftKey) parts.push('Shift')
  if (event.metaKey) parts.push('Super')
  if (parts.length === 0) return null
  const key = SPECIAL_KEYS[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : event.key)
  return [...parts, key].join('+')
}

function onRecordKey(event: KeyboardEvent): void {
  if (!recording.value) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') {
    stopRecording()
    return
  }
  const accelerator = acceleratorFromEvent(event)
  if (!accelerator) {
    recordHint.value = '快捷键必须包含至少一个修饰键（Ctrl / Alt / Shift / Win）'
    return
  }
  recordHint.value = ''
  stopRecording()
  void saveShortcut(accelerator)
}

function startRecording(): void {
  if (recording.value) return
  recordHint.value = ''
  recording.value = true
  window.addEventListener('keydown', onRecordKey, true)
}

function stopRecording(): void {
  recording.value = false
  recordHint.value = ''
  window.removeEventListener('keydown', onRecordKey, true)
}

async function saveShortcut(accelerator: string): Promise<void> {
  const result = await store.setWidgetShortcut(accelerator)
  if (result.registered) toast.success(`快捷键已更新为 ${shortcutLabel.value}`)
}

async function restoreDefault(): Promise<void> {
  const result = await store.setWidgetShortcut(DEFAULT_WIDGET_SHORTCUT)
  if (result.registered) toast.success(`快捷键已恢复为 ${shortcutLabel.value}`)
}

async function clearShortcut(): Promise<void> {
  const result = await store.setWidgetShortcut('')
  if (result.registered) toast.success('已清除唤出快捷键')
}

onUnmounted(() => {
  stopRecording()
})

async function onImportFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const result = await store.importHolidays(text)
    importMessage.value = { error: !result.ok, text: result.message }
  } catch {
    importMessage.value = { error: true, text: '导入失败：无法读取所选文件。' }
    toast.error('读取文件失败')
  } finally {
    input.value = ''
  }
}

function onQuit(): void {
  if (window.confirm('确定退出应用？退出后本次不再提醒；开机自启设置不会被关闭，重启电脑后仍会自启。')) {
    void store.quit()
  }
}
</script>

<style scoped>
.shortcut-controls {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.shortcut-feedback {
  padding-bottom: 6px;
}
.shortcut-guide {
  margin: 2px 0 0;
}
.pet-pack-select {
  min-width: 160px;
  padding: 6px 10px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  font-size: 13px;
  background: #ffffff;
}
</style>
