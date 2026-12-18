<template>
  <form class="rule-editor" novalidate @submit.prevent="submit">
    <div class="rule-field">
      <span class="field-label">适用星期</span>
      <div class="weekday-picker" role="group" aria-label="适用星期">
        <button
          v-for="day in WEEKDAY_OPTIONS"
          :key="day"
          class="weekday-chip"
          :class="{ 'is-active': weekdays.includes(day) }"
          type="button"
          :aria-pressed="weekdays.includes(day)"
          :aria-label="`适用星期 ${WEEKDAY_LABELS[day]}`"
          @click="toggleWeekday(day)"
        >
          {{ WEEKDAY_LABELS[day] }}
        </button>
      </div>
    </div>

    <div class="rule-time-row">
      <label class="rule-field">
        <span class="field-label">生效开始</span>
        <input v-model="startTime" class="input" type="time" aria-label="生效开始时间" @input="errorMessage = ''" />
      </label>
      <label class="rule-field">
        <span class="field-label">生效结束</span>
        <input v-model="endTime" class="input" type="time" aria-label="生效结束时间" @input="errorMessage = ''" />
      </label>
    </div>

    <div class="rule-field">
      <span class="field-label">提醒时点（最多 {{ MAX_FIRE_TIMES }} 个）</span>
      <div class="fire-time-adder">
        <input
          v-model="fireInput"
          class="input"
          type="time"
          aria-label="添加提醒时点"
          @input="errorMessage = ''"
          @keydown.enter.prevent="addFireTime"
        />
        <button class="btn" type="button" :disabled="!fireInput" @click="addFireTime">添加</button>
      </div>
      <div v-if="fireTimes.length > 0" class="fire-time-chips">
        <span v-for="(time, index) in fireTimes" :key="`${time}-${index}`" class="tag tag-teal fire-chip">
          {{ time }}
          <button
            class="fire-chip-remove"
            type="button"
            :aria-label="`删除提醒时点 ${time}`"
            @click="removeFireTime(index)"
          >
            <AppIcon name="x" size="sm" />
          </button>
        </span>
      </div>
      <p v-else class="field-help">尚未添加提醒时点；保存后该规则不会触发提醒，可稍后编辑补充。</p>
    </div>

    <div class="rule-switch-row">
      <div class="setting-copy">
        <strong>启用规则</strong>
        <span>停用后保留配置但不再触发提醒</span>
      </div>
      <label class="switch">
        <input v-model="enabled" type="checkbox" aria-label="启用规则" @change="errorMessage = ''" />
        <span class="switch-track"></span>
      </label>
    </div>

    <p v-if="errorMessage" class="field-error" role="alert">{{ errorMessage }}</p>

    <div class="rule-editor-actions">
      <button class="btn btn-primary" type="submit">保存</button>
      <button class="btn" type="button" @click="emit('cancel')">取消</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { ReminderRuleDTO, ReminderRuleInput } from '../../shared/types'
import {
  DEFAULT_TIME_RANGE,
  DEFAULT_WEEKDAYS,
  MAX_FIRE_TIMES,
  WEEKDAY_LABELS,
  validateReminderRuleInput
} from '../../shared/reminderRule'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ initial?: ReminderRuleDTO }>()
const emit = defineEmits<{
  (e: 'save', input: ReminderRuleInput): void
  (e: 'cancel'): void
}>()

const WEEKDAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7]
const initial = props.initial

const weekdays = ref<number[]>(initial ? [...initial.weekdays] : [...DEFAULT_WEEKDAYS])
const startTime = ref(initial?.startTime ?? DEFAULT_TIME_RANGE.startTime)
const endTime = ref(initial?.endTime ?? DEFAULT_TIME_RANGE.endTime)
const fireTimes = ref<string[]>(initial ? [...initial.fireTimes] : [])
const enabled = ref(initial ? initial.enabled : true)
const fireInput = ref('')
const errorMessage = ref('')

function toggleWeekday(day: number): void {
  errorMessage.value = ''
  weekdays.value = weekdays.value.includes(day)
    ? weekdays.value.filter((item) => item !== day)
    : [...weekdays.value, day].sort((a, b) => a - b)
}

function addFireTime(): void {
  if (!fireInput.value) {
    errorMessage.value = '请选择提醒时点'
    return
  }
  fireTimes.value = [...fireTimes.value, fireInput.value].sort()
  fireInput.value = ''
  errorMessage.value = ''
}

function removeFireTime(index: number): void {
  fireTimes.value = fireTimes.value.filter((_, itemIndex) => itemIndex !== index)
  errorMessage.value = ''
}

function submit(): void {
  const result = validateReminderRuleInput({
    id: initial?.id,
    weekdays: weekdays.value,
    startTime: startTime.value,
    endTime: endTime.value,
    fireTimes: fireTimes.value,
    enabled: enabled.value
  })
  if (!result.ok) {
    errorMessage.value = result.message
    return
  }
  errorMessage.value = ''
  emit('save', result.value)
}
</script>

<style scoped>
.rule-editor {
  display: grid;
  gap: 14px;
  padding: 8px 0 4px;
}
.rule-field {
  display: block;
  min-width: 0;
}
.weekday-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.weekday-chip {
  min-height: 34px;
  padding: 0 12px;
  color: var(--label);
  border: 1px solid var(--separator);
  border-radius: 999px;
  background: var(--card);
  font-size: 13px;
  font-weight: 500;
  transition: background 150ms ease, border-color 150ms ease, color 150ms ease;
}
.weekday-chip:hover {
  border-color: var(--blue);
}
.weekday-chip.is-active {
  color: var(--card);
  border-color: var(--blue);
  background: var(--blue);
  font-weight: 600;
}
.rule-time-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.fire-time-adder {
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 320px;
}
.fire-time-adder .input {
  flex: 1;
  min-width: 0;
}
.fire-time-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.fire-chip {
  gap: 3px;
  padding: 3px 6px 3px 10px;
}
.fire-chip-remove {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  padding: 0;
  color: inherit;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.fire-chip-remove:hover {
  background: var(--fill);
}
.fire-chip-remove .icon {
  width: 12px;
  height: 12px;
}
.rule-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 10px 0;
  border-top: 1px solid var(--separator);
}
.rule-editor-actions {
  display: flex;
  gap: 8px;
}
</style>
