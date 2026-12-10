<template>
  <div class="reminder-window">
    <header class="reminder-top">
      <span class="reminder-brand"><AppIcon name="bell" size="sm" />待办提醒</span>
      <button class="icon-btn" type="button" aria-label="关闭" title="关闭" @click="close">
        <AppIcon name="x" size="sm" />
      </button>
    </header>

    <div class="reminder-content">
      <div v-if="loading" class="skeleton-list" aria-busy="true">
        <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
        <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
      </div>

      <div v-else-if="error" class="reminder-state">
        <div class="state-icon"><AppIcon name="triangle-alert" /></div>
        <h2>提醒读取失败</h2>
        <p>暂时无法读取待办，请稍后重试。</p>
        <button class="btn" type="button" @click="load">重新读取</button>
      </div>

      <template v-else>
        <div class="reminder-heading">
          <div class="reminder-bell"><AppIcon name="bell" /></div>
          <div>
            <h1>该复盘一下了</h1>
            <p>{{ headingSub }}</p>
          </div>
        </div>

        <template v-if="isEmpty">
          <div class="reminder-state">
            <div class="state-icon"><AppIcon name="check-circle-2" /></div>
            <h2>当前没有待办事项</h2>
            <p>今天和历史都已清空，稍后再来。</p>
          </div>
        </template>

        <template v-else>
          <section v-if="todayNew.length" class="reminder-group">
            <h3 class="reminder-group-title">今日新增</h3>
            <div class="reminder-list">
              <label
                v-for="item in todayNew"
                :key="item.id"
                class="reminder-item"
                :class="{ 'is-done': item.status === 'done' }"
              >
                <input
                  class="todo-check"
                  type="checkbox"
                  :checked="item.status === 'done'"
                  :aria-label="`${item.status === 'done' ? '恢复未完成' : '标记完成'}：${item.content}`"
                  @change="toggle(item)"
                />
                <div>
                  <p>{{ item.content }}</p>
                  <time v-if="item.status === 'done' && item.completedAt">完成于 {{ time(item.completedAt) }}</time>
                  <time v-else>今天</time>
                </div>
              </label>
            </div>
          </section>

          <section v-if="openItems.length" class="reminder-group">
            <h3 class="reminder-group-title">历史未完成</h3>
            <div class="reminder-list">
              <label v-for="item in openItems" :key="item.id" class="reminder-item">
                <input
                  class="todo-check"
                  type="checkbox"
                  :checked="false"
                  :aria-label="`标记完成：${item.content}`"
                  @change="toggle(item)"
                />
                <div>
                  <p>{{ item.content }}</p>
                  <time>{{ shortDate(item.todoDate) }} · {{ weekdayLabel(item.todoDate) }}</time>
                </div>
              </label>
            </div>
          </section>
        </template>

        <div class="reminder-foot">
          <span>关闭不影响待办与提醒设置</span>
          <button class="btn" type="button" @click="close">稍后处理</button>
        </div>
        <p class="reminder-note">勾选会立即同步到主窗口；直接关闭则不做任何变更。</p>
      </template>
    </div>

    <ToastHost />
    <IconSprite />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { ReminderPayloadDTO, TodoDTO } from '../shared/types'
import { api, reportError, subscribe } from './api/desktop'
import AppIcon from './components/AppIcon.vue'
import IconSprite from './components/IconSprite.vue'
import ToastHost from './components/ToastHost.vue'
import { shortDate, timeOf, weekdayLabel } from './utils/format'

const payload = ref<ReminderPayloadDTO | null>(null)
const loading = ref(true)
const error = ref(false)

const todayNew = computed(() => payload.value?.todayNew ?? [])
const openItems = computed(() => payload.value?.openItems ?? [])
const isEmpty = computed(() => todayNew.value.length === 0 && openItems.value.length === 0)
const headingSub = computed(() => {
  if (!payload.value) return ''
  return `${shortDate(payload.value.date)} ${weekdayLabel(payload.value.date)} · 勾选即完成`
})

async function load(): Promise<void> {
  loading.value = true
  error.value = false
  try {
    payload.value = await api.getReminder()
  } catch (err) {
    error.value = true
    reportError(err)
  } finally {
    loading.value = false
  }
}

async function toggle(item: TodoDTO): Promise<void> {
  try {
    await api.setTodoStatus({ id: item.id, completed: item.status === 'open' })
    await load()
  } catch (err) {
    reportError(err)
    await load()
  }
}

function close(): void {
  void api.closeWindow()
}

function time(value: number | null): string {
  return value ? timeOf(value) : ''
}

let off: (() => void) | undefined
onMounted(() => {
  void load()
  off = subscribe('todo:changed', () => {
    void load()
  })
})
onUnmounted(() => off?.())
</script>
