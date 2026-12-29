<template>
  <form class="composer" :class="{ 'composer-compact': !dateEditable }" novalidate @submit.prevent="submit">
    <div class="composer-main">
      <span class="composer-plus"><AppIcon name="plus" /></span>
      <input
        ref="inputRef"
        v-model="text"
        class="composer-input"
        type="text"
        maxlength="500"
        :placeholder="placeholder"
        aria-label="新待办内容"
        autocomplete="off"
        @input="error = ''"
      />
    </div>
    <p v-if="error" class="composer-error" role="alert">{{ error }}</p>
    <div class="composer-foot">
      <label v-if="dateEditable" class="date-field">
        <AppIcon name="calendar-days" size="sm" />
        <span class="sr-only">归属日期</span>
        <input v-model="date" type="date" />
      </label>
      <span v-else-if="showDate" class="date-field">
        <AppIcon name="calendar-days" size="sm" />
        归属日期 {{ date ? shortDate(date) : '今天' }}
      </span>
      <div style="display: flex; align-items: center; gap: 12px">
        <span class="muted" style="font-size: 11px">{{ text.length }} / 500</span>
        <button class="btn btn-primary" type="submit">
          {{ buttonText }}
          <AppIcon name="arrow-up-right" size="sm" />
        </button>
      </div>
    </div>
  </form>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { todayLocal } from '../../shared/dateWeek'
import { shortDate } from '../utils/format'
import AppIcon from './AppIcon.vue'

const props = withDefaults(
  defineProps<{
    placeholder?: string
    dateEditable?: boolean
    showDate?: boolean
    date?: string
    buttonText?: string
  }>(),
  {
    placeholder: '写下一项具体待办，按 Enter 保存',
    dateEditable: false,
    showDate: false,
    date: undefined,
    buttonText: '记下待办'
  }
)

const emit = defineEmits<{ submit: [payload: { content: string; date?: string }] }>()

const text = ref('')
const date = ref(props.date ?? todayLocal())
const error = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

watch(
  () => props.date,
  (value) => {
    if (value) date.value = value
  }
)

function submit(): void {
  const content = text.value.trim()
  if (!content) {
    error.value = '先写下待办内容，再保存。'
    inputRef.value?.focus()
    return
  }
  if (text.value.length > 500) {
    error.value = `当前 ${text.value.length} 字，请精简到 500 字以内。`
    inputRef.value?.focus()
    return
  }
  emit('submit', { content, date: props.dateEditable ? date.value : undefined })
  text.value = ''
  error.value = ''
  inputRef.value?.focus()
}
</script>
