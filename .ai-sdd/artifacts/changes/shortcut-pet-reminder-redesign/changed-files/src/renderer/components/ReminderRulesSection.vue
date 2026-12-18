<template>
  <div class="reminder-rules">
    <div class="settings-group-title reminder-rules-head">
      <div>
        <h2>待办提醒规则</h2>
        <p>按星期、生效时间段与提醒时点自由配置；周汇总仍固定每周五 16:30</p>
      </div>
      <button
        v-if="!editorOpen && rules.length > 0"
        class="btn btn-primary"
        type="button"
        :disabled="store.state.savingRule"
        @click="startCreate"
      >
        <AppIcon name="plus" size="sm" />新增规则
      </button>
    </div>

    <p v-if="store.state.ruleError && !editorOpen" class="field-error rule-error" role="alert">
      {{ store.state.ruleError }}
      <button class="text-link" type="button" @click="retryLoad">重试</button>
    </p>

    <div v-if="editorOpen" class="rule-editor-wrap">
      <h3 class="rule-editor-title">{{ editingRule ? '编辑提醒规则' : '新增提醒规则' }}</h3>
      <fieldset class="rule-editor-fieldset" :disabled="store.state.savingRule">
        <ReminderRuleEditor
          :key="editingRule?.id ?? 'new'"
          :initial="editingRule ?? undefined"
          @save="onSave"
          @cancel="closeEditor"
        />
      </fieldset>
      <p v-if="saveError" class="field-error" role="alert">{{ saveError }}</p>
    </div>

    <template v-else>
      <ul v-if="rules.length > 0" class="rule-list">
        <li v-for="rule in rules" :key="rule.id" class="rule-row">
          <div class="rule-main">
            <div class="rule-meta">
              <strong class="rule-weekdays">{{ weekdaySummary(rule.weekdays) }}</strong>
              <span class="tag">{{ timeRangeLabel(rule) }}</span>
              <span class="rule-state" :class="{ 'is-off': !rule.enabled }">{{ rule.enabled ? '已启用' : '已停用' }}</span>
            </div>
            <div v-if="rule.fireTimes.length > 0" class="rule-fire-times">
              <span v-for="time in rule.fireTimes" :key="time" class="tag tag-teal">{{ time }}</span>
            </div>
            <p v-else class="field-help">未设置提醒时点，该规则不会触发提醒</p>
          </div>
          <div class="rule-actions">
            <label class="switch" :title="rule.enabled ? '停用规则' : '启用规则'">
              <input
                type="checkbox"
                :checked="rule.enabled"
                :disabled="store.state.savingRule"
                :aria-label="`${rule.enabled ? '停用' : '启用'}规则：${weekdaySummary(rule.weekdays)}`"
                @change="onToggle(rule, $event)"
              />
              <span class="switch-track"></span>
            </label>
            <button
              class="icon-btn"
              type="button"
              :disabled="store.state.savingRule"
              aria-label="编辑规则"
              title="编辑"
              @click="startEdit(rule)"
            >
              <AppIcon name="pencil" size="sm" />
            </button>
            <button
              class="icon-btn danger"
              type="button"
              :disabled="store.state.savingRule"
              aria-label="删除规则"
              title="删除"
              @click="onDelete(rule)"
            >
              <AppIcon name="trash-2" size="sm" />
            </button>
          </div>
        </li>
      </ul>
      <InlineEmpty
        v-else
        title="暂无待办提醒规则"
        description="点击下方按钮配置适用星期、生效时间段与提醒时点。"
      >
        <button class="btn btn-primary" type="button" :disabled="store.state.savingRule" @click="startCreate">
          <AppIcon name="plus" size="sm" />新增规则
        </button>
      </InlineEmpty>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ReminderRuleDTO, ReminderRuleInput } from '../../shared/types'
import { WEEKDAY_LABELS } from '../../shared/reminderRule'
import { useSettingsStore } from '../stores/useSettings'
import AppIcon from './AppIcon.vue'
import InlineEmpty from './InlineEmpty.vue'
import ReminderRuleEditor from './ReminderRuleEditor.vue'

const store = useSettingsStore()
const rules = computed(() => store.state.reminderRules)
const editorOpen = ref(false)
const editingRule = ref<ReminderRuleDTO | null>(null)
const saveError = ref('')

function startCreate(): void {
  editingRule.value = null
  saveError.value = ''
  editorOpen.value = true
}

function startEdit(rule: ReminderRuleDTO): void {
  editingRule.value = rule
  saveError.value = ''
  editorOpen.value = true
}

function closeEditor(): void {
  editorOpen.value = false
  editingRule.value = null
  saveError.value = ''
  if (store.state.ruleError) store.state.ruleError = null
}

async function onSave(input: ReminderRuleInput): Promise<void> {
  if (store.state.savingRule) return
  saveError.value = ''
  const result = await store.saveReminderRule(input)
  if (result.ok) {
    closeEditor()
  } else {
    saveError.value = result.message ?? '保存失败，请重试'
  }
}

async function onToggle(rule: ReminderRuleDTO, event: Event): Promise<void> {
  const target = event.target as HTMLInputElement
  if (store.state.savingRule) {
    target.checked = rule.enabled
    return
  }
  const result = await store.saveReminderRule({
    id: rule.id,
    weekdays: rule.weekdays,
    startTime: rule.startTime,
    endTime: rule.endTime,
    fireTimes: rule.fireTimes,
    enabled: target.checked
  })
  if (!result.ok) target.checked = rule.enabled
}

async function onDelete(rule: ReminderRuleDTO): Promise<void> {
  if (store.state.savingRule) return
  if (!window.confirm('确定删除该待办提醒规则？')) return
  await store.deleteReminderRule(rule.id)
}

function retryLoad(): void {
  void store.loadReminderRules()
}

function weekdaySummary(weekdays: number[]): string {
  const sorted = [...new Set(weekdays)].sort((a, b) => a - b)
  const joined = sorted.join(',')
  if (joined === '1,2,3,4,5') return '周一至周五'
  if (joined === '1,2,3,4,5,6,7') return '每天'
  if (joined === '6,7') return '周六、周日'
  return sorted.map((day) => WEEKDAY_LABELS[day] ?? String(day)).join('、')
}

function timeRangeLabel(rule: ReminderRuleDTO): string {
  if (rule.startTime === '00:00' && rule.endTime === '23:59') return '全天'
  return `${rule.startTime}–${rule.endTime}`
}
</script>

<style scoped>
.reminder-rules {
  padding-bottom: 4px;
}
.reminder-rules-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.reminder-rules-head > div {
  min-width: 0;
}
.rule-error {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0 8px;
}
.rule-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
}
.rule-row + .rule-row {
  border-top: 1px solid var(--separator);
}
.rule-main {
  min-width: 0;
  flex: 1;
}
.rule-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.rule-weekdays {
  font-size: 14.5px;
  font-weight: 600;
}
.rule-state {
  color: var(--green);
  font-size: 12px;
  font-weight: 600;
}
.rule-state.is-off {
  color: var(--secondary);
}
.rule-fire-times {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 7px;
}
.rule-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.rule-editor-wrap {
  padding: 4px 0 12px;
}
.rule-editor-title {
  margin: 0 0 4px;
  font-size: 14.5px;
  font-weight: 600;
}
.rule-editor-fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
@media (max-width: 640px) {
  .rule-row {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
