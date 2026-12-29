<template>
  <section>
    <div class="page-intro">
      <div>
        <h2>今日</h2>
        <p>今天的待办与完成记录</p>
      </div>
      <div class="date-lockup">
        <strong>{{ shortDate(store.state.date) }}</strong>
        <span>{{ weekdayLabel(store.state.date) }} · 本地日期</span>
      </div>
    </div>

    <div class="today-grid">
      <section aria-label="今日待办">
        <TodoInput show-date :date="store.state.date" button-text="添加" placeholder="添加一条待办…" @submit="onCreate" />

        <div v-if="store.state.loading" class="skeleton-list" aria-busy="true">
          <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
          <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
        </div>

        <template v-else>
          <div class="section-heading">
            <h2>未完成 · {{ openItems.length }}</h2>
            <span>{{ openItems.length }} 项待完成</span>
          </div>
          <div class="todo-list">
            <TodoItem
              v-for="item in openItems"
              :key="item.id"
              :todo="item"
              context="today"
              @toggle="store.toggle"
              @update="onUpdate"
              @delete="onDelete"
            />
            <InlineEmpty
              v-if="openItems.length === 0"
              title="今天还没有待办"
              description="在上方写下第一件具体的小事，它会留在今天。"
            />
          </div>

          <div class="section-heading" style="margin-top: 26px">
            <h2>已完成 · {{ doneItems.length }}</h2>
            <span>今日</span>
          </div>
          <div class="todo-list">
            <TodoItem
              v-for="item in doneItems"
              :key="item.id"
              :todo="item"
              context="today"
              @toggle="store.toggle"
              @update="onUpdate"
              @delete="onDelete"
            />
            <InlineEmpty
              v-if="doneItems.length === 0"
              title="还没有已完成记录"
              description="完成一项后，它会留在这份清单里。"
            />
          </div>
        </template>
      </section>

      <aside class="today-aside" aria-label="本周概览">
        <section class="aside-section">
          <p class="aside-kicker">本周进度</p>
          <div class="weekly-stat"><strong>{{ weekStats.done }}</strong><span>/ {{ weekStats.total }} 项已完成</span></div>
          <div class="progress-track" :aria-label="`本周完成比例 ${progress}%`">
            <div class="progress-value" :style="{ width: `${progress}%` }"></div>
          </div>
          <div class="weekly-stat-caption"><span>完成率</span><span>{{ progress }}%</span></div>
          <div class="aside-divider"></div>
          <RouterLink class="text-link" to="/summary">
            查看本周汇总<AppIcon name="arrow-up-right" size="sm" />
          </RouterLink>
        </section>
        <section class="aside-section">
          <p class="aside-kicker">工作日</p>
          <div class="week-mini">
            <span v-for="day in weekDays" :key="day.date" :class="{ 'is-today': day.isToday }"><small>{{ day.label }}</small><b>{{ Number(day.date.slice(8)) }}</b><i></i></span>
          </div>
          <p>下一次汇总：周五 16:30<br />节假日自动顺延</p>
          <RouterLink class="text-link" to="/settings">
            <AppIcon name="bell" size="sm" />调整提醒
          </RouterLink>
        </section>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive } from 'vue'
import { addDays, currentWeekStart, todayLocal, weekEndOf } from '../../shared/dateWeek'
import type { TodoDTO } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'
import AppIcon from '../components/AppIcon.vue'
import InlineEmpty from '../components/InlineEmpty.vue'
import TodoInput from '../components/TodoInput.vue'
import TodoItem from '../components/TodoItem.vue'
import { useTodos } from '../stores/useTodos'
import { shortDate, weekdayLabel } from '../utils/format'

const store = useTodos({ filter: 'day' })
const openItems = computed(() => store.state.items.filter((item) => item.status === 'open'))
const doneItems = computed(() => store.state.items.filter((item) => item.status === 'done'))

const weekStats = reactive({ total: 0, done: 0 })
const progress = computed(() =>
  weekStats.total ? Math.round((weekStats.done / weekStats.total) * 100) : 0
)

const weekDays = computed(() => {
  const start = currentWeekStart()
  const labels = ['一', '二', '三', '四', '五']
  return labels.map((label, index) => {
    const date = addDays(start, index)
    return { label, date, isToday: date === todayLocal() }
  })
})

async function loadWeekStats(): Promise<void> {
  try {
    const all = await api.listTodos({ filter: 'all' })
    const start = currentWeekStart()
    const end = weekEndOf(start)
    const week = all.filter((item) => item.todoDate >= start && item.todoDate <= end)
    weekStats.total = week.length
    weekStats.done = week.filter((item) => item.status === 'done').length
  } catch (error) {
    reportError(error)
  }
}

let refreshTimer: number | undefined
let unsubscribe: (() => void) | undefined

onMounted(() => {
  void loadWeekStats()
  unsubscribe = subscribe('todo:changed', () => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    refreshTimer = window.setTimeout(() => {
      void loadWeekStats()
    }, 100)
  })
})

onUnmounted(() => {
  if (refreshTimer) window.clearTimeout(refreshTimer)
  unsubscribe?.()
})

async function onCreate(payload: { content: string }): Promise<void> {
  await store.create(payload.content)
}

async function onUpdate(payload: { id: string; content: string }): Promise<void> {
  await store.update(payload.id, payload.content)
}

async function onDelete(todo: TodoDTO): Promise<void> {
  if (window.confirm(`确定删除「${todo.content}」？删除后不再出现在任何列表与汇总中。`)) {
    await store.remove(todo.id)
  }
}
</script>
