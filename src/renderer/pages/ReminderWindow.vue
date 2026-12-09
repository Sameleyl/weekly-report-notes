<template>
  <div class="reminder-shell">
    <div class="reminder-window">
      <div class="reminder-top">
        <span class="reminder-brand"><AppIcon name="bell" size="sm" />待办提醒</span>
        <button class="icon-btn" type="button" aria-label="关闭提醒小窗" @click="close">
          <AppIcon name="x" size="sm" />
        </button>
      </div>

      <div class="reminder-content">
        <div v-if="state.loading" class="reminder-state" aria-busy="true">
          <div class="state-icon"><AppIcon name="refresh-cw" /></div>
          <h2>正在读取待办</h2>
          <p>正在整理今天尚未完成的事项。</p>
        </div>

        <div v-else-if="isEmpty" class="reminder-state">
          <div class="state-icon clay"><AppIcon name="triangle-alert" /></div>
          <h2>当前没有待办事项</h2>
          <p>{{ state.date }} 没有新增，也没有历史未完成待办。</p>
          <button class="btn btn-primary" type="button" @click="close">关闭</button>
        </div>

        <template v-else>
          <div class="reminder-heading">
            <div class="reminder-bell"><AppIcon name="bell" /></div>
            <div>
              <h1>还有 {{ pendingCount }} 项待处理</h1>
              <p>
                {{ weekdayLabel(state.date) }} · {{ shortDate(state.date) }}
                <span v-if="state.isNonWorkday"> · 非工作日</span>
              </p>
            </div>
          </div>

          <div class="section-heading" style="margin: 18px 0 6px">
            <h3>今日新增 · {{ state.todayNew.length }}</h3>
          </div>
          <div v-if="state.todayNew.length" class="reminder-list">
            <div
              v-for="item in state.todayNew"
              :key="item.id"
              class="reminder-item"
              :class="{ 'is-done': item.status === 'done' }"
            >
              <input
                class="todo-check"
                type="checkbox"
                :checked="item.status === 'done'"
                :aria-label="`完成：${item.content}`"
                @change="toggle(item)"
              />
              <div>
                <p>{{ item.content }}</p>
                <time>{{ item.status === 'done' ? '已完成' : '今天记录' }}</time>
              </div>
            </div>
          </div>
          <InlineEmpty v-else title="今日暂无新增" description="今天还没有新的记录。" />

          <div class="section-heading" style="margin: 22px 0 6px">
            <h3>历史未完成 · {{ state.openItems.length }}</h3>
          </div>
          <div v-if="state.openItems.length" class="reminder-list">
            <div
              v-for="item in state.openItems"
              :key="item.id"
              class="reminder-item"
              :class="{ 'is-done': item.status === 'done' }"
            >
              <input
                class="todo-check"
                type="checkbox"
                :checked="item.status === 'done'"
                :aria-label="`完成：${item.content}`"
                @change="toggle(item)"
              />
              <div>
                <p>{{ item.content }}</p>
                <time>{{ shortDate(item.todoDate) }} 遗留</time>
              </div>
            </div>
          </div>
          <InlineEmpty v-else title="没有历史未完成待办" description="之前的事项都已收束。" />

          <div class="reminder-foot">
            <span>勾选即完成，并同步到今日清单</span>
            <button class="btn btn-quiet" type="button" @click="close">稍后处理</button>
          </div>
          <p class="reminder-note">关闭小窗不会改变任何待办状态，也不会关闭提醒开关。</p>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive } from 'vue'
import type { TodoDTO } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'
import AppIcon from '../components/AppIcon.vue'
import InlineEmpty from '../components/InlineEmpty.vue'
import { shortDate, weekdayLabel } from '../utils/format'

const state = reactive({
  date: '',
  todayNew: [] as TodoDTO[],
  openItems: [] as TodoDTO[],
  isNonWorkday: false,
  loading: true
})

const isEmpty = computed(() => state.todayNew.length === 0 && state.openItems.length === 0)
const pendingCount = computed(
  () =>
    state.todayNew.filter((item) => item.status === 'open').length +
    state.openItems.filter((item) => item.status === 'open').length
)

async function load(): Promise<void> {
  state.loading = true
  try {
    const payload = await api.getReminderPayload({})
    state.date = payload.date
    state.todayNew = payload.todayNew
    state.openItems = payload.openItems
    state.isNonWorkday = payload.isNonWorkday
  } catch (error) {
    reportError(error)
  } finally {
    state.loading = false
  }
}

function applyUpdated(updated: TodoDTO): void {
  for (const list of [state.todayNew, state.openItems]) {
    const index = list.findIndex((item) => item.id === updated.id)
    if (index >= 0) list[index] = updated
  }
}

async function toggle(item: TodoDTO): Promise<void> {
  try {
    const updated = await api.setTodoStatus({ id: item.id, completed: item.status === 'open' })
    applyUpdated(updated)
  } catch (error) {
    reportError(error)
    await load()
  }
}

function close(): void {
  window.close()
}

let unsubscribe: (() => void) | undefined

onMounted(() => {
  void load()
  unsubscribe = subscribe('reminder:open', () => {
    void load()
  })
})

onUnmounted(() => {
  unsubscribe?.()
})
</script>
