<template>
  <section>
    <div class="page-intro">
      <div>
        <p class="eyebrow">每日日报</p>
        <h2>把今天的工作，写成一份日报</h2>
        <p>可参考当日待办自行整理；保存后会自动归入对应周的周汇总。</p>
      </div>
      <div class="date-lockup">
        <strong>{{ shortDate(selectedDate) }}</strong>
        <span>{{ weekdayLabel(selectedDate) }} · 本地日期</span>
      </div>
    </div>

    <div class="daily-toolbar">
      <button class="btn" type="button" aria-label="前一天" @click="shiftDay(-1)">前一天</button>
      <input v-model="selectedDate" class="daily-date-input" type="date" aria-label="日报日期" @change="onDateChange" />
      <button class="btn" type="button" aria-label="后一天" @click="shiftDay(1)">后一天</button>
      <button v-if="selectedDate !== today" class="btn btn-quiet" type="button" @click="goToday">回到今天</button>
      <span v-if="savedLabel" class="daily-saved" role="status">{{ savedLabel }}</span>
    </div>

    <div class="daily-week-strip" aria-label="本周日报进度">
      <button
        v-for="day in weekDays"
        :key="day.date"
        type="button"
        class="daily-week-day"
        :class="{ 'has-report': day.hasReport, 'is-selected': day.date === selectedDate, 'is-today': day.date === today }"
        @click="selectDate(day.date)"
      >
        <strong>{{ day.label }}</strong>
        <span>{{ day.short }}</span>
        <em>{{ day.hasReport ? '已写' : '未写' }}</em>
      </button>
    </div>

    <div class="daily-grid">
      <section class="daily-editor" aria-label="日报编辑">
        <div class="section-heading">
          <h2>{{ shortDate(selectedDate) }} {{ weekdayLabel(selectedDate) }} 日报</h2>
          <span>最多 5000 字，留空保存可清除当日日报</span>
        </div>
        <textarea
          v-model="content"
          class="daily-textarea"
          rows="14"
          placeholder="写下今天完成的事、进展与明日计划……"
          aria-label="日报内容"
          :disabled="loading"
        ></textarea>
        <div class="daily-actions">
          <button class="btn btn-primary" type="button" :disabled="saving || loading" @click="save">
            <AppIcon name="save" size="sm" />{{ saving ? '保存中…' : '保存日报' }}
          </button>
          <button class="btn" type="button" :disabled="!canDraft" @click="draftFromTodos">
            <AppIcon name="list-checks" size="sm" />从当日待办生成草稿
          </button>
        </div>
      </section>

      <aside class="daily-aside" aria-label="当日待办参考">
        <section class="aside-section">
          <p class="aside-kicker">当日待办参考</p>
          <h3>完成 {{ doneTodos.length }} 项 · 未完成 {{ openTodos.length }} 项</h3>
          <div v-if="todosLoading" class="skeleton-list" aria-busy="true">
            <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
          </div>
          <template v-else>
            <ul class="daily-todo-list">
              <li v-for="todo in sortedTodos" :key="todo.id" :class="{ done: todo.status === 'done' }">
                <AppIcon :name="todo.status === 'done' ? 'check-circle-2' : 'circle-dashed'" size="sm" />
                <span>{{ todo.content }}</span>
              </li>
              <li v-if="sortedTodos.length === 0" class="daily-todo-empty">这一天没有待办记录</li>
            </ul>
            <p class="daily-hint">日报由你自己总结整理，周汇总不会直接读取待办。</p>
          </template>
        </section>
        <RouterLink class="text-link" :to="{ path: '/summary', query: { weekStart: weekStart } }">
          查看本周周报<AppIcon name="arrow-up-right" size="sm" />
        </RouterLink>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { addDays, isValidDateString, todayLocal, weekStartOf } from '../../shared/dateWeek'
import type { DailyReportDTO, TodoDTO } from '../../shared/types'
import { api, reportError, subscribe } from '../api/desktop'
import { toast } from '../api/toast'
import AppIcon from '../components/AppIcon.vue'
import { shortDate, weekdayLabel } from '../utils/format'

const route = useRoute()
const today = todayLocal()
const routeDate = typeof route.query.date === 'string' && isValidDateString(route.query.date) ? route.query.date : today

const selectedDate = ref(routeDate)
const content = ref('')
const loading = ref(false)
const saving = ref(false)
const savedAt = ref<number | null>(null)
const todos = ref<TodoDTO[]>([])
const todosLoading = ref(false)
const weekReports = ref<DailyReportDTO[]>([])

const weekStart = computed(() => weekStartOf(selectedDate.value))
const doneTodos = computed(() => todos.value.filter((item) => item.status === 'done'))
const openTodos = computed(() => todos.value.filter((item) => item.status === 'open'))
const sortedTodos = computed(() => [...doneTodos.value, ...openTodos.value])
const canDraft = computed(() => todos.value.length > 0)
const savedLabel = computed(() => {
  if (!savedAt.value) return ''
  const date = new Date(savedAt.value)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `已保存 ${hh}:${mm}`
})

const weekDays = computed(() => {
  const start = weekStartOf(selectedDate.value)
  const labels = ['周一', '周二', '周三', '周四', '周五']
  return labels.map((label, index) => {
    const date = addDays(start, index)
    return {
      date,
      label,
      short: shortDate(date),
      hasReport: weekReports.value.some((report) => report.date === date),
      isToday: date === today
    }
  })
})

async function loadReport(): Promise<void> {
  loading.value = true
  savedAt.value = null
  try {
    const report = await api.getDailyReport({ date: selectedDate.value })
    content.value = report?.content ?? ''
    savedAt.value = report?.updatedAt ?? null
  } catch (error) {
    reportError(error)
  } finally {
    loading.value = false
  }
}

async function loadTodos(): Promise<void> {
  todosLoading.value = true
  try {
    todos.value = await api.listTodos({ filter: 'day', date: selectedDate.value })
  } catch (error) {
    reportError(error)
  } finally {
    todosLoading.value = false
  }
}

async function loadWeekReports(): Promise<void> {
  try {
    const start = weekStartOf(selectedDate.value)
    weekReports.value = await api.listDailyReports({ startDate: start, endDate: addDays(start, 4) })
  } catch (error) {
    reportError(error)
  }
}

async function loadAll(): Promise<void> {
  await Promise.all([loadReport(), loadTodos(), loadWeekReports()])
}

function selectDate(date: string): void {
  if (!isValidDateString(date)) return
  selectedDate.value = date
}

function shiftDay(delta: number): void {
  selectedDate.value = addDays(selectedDate.value, delta)
}

function goToday(): void {
  selectedDate.value = todayLocal()
}

function onDateChange(): void {
  if (!isValidDateString(selectedDate.value)) selectedDate.value = todayLocal()
}

async function save(): Promise<void> {
  saving.value = true
  try {
    const report = await api.saveDailyReport({ date: selectedDate.value, content: content.value })
    if (report) {
      content.value = report.content
      savedAt.value = report.updatedAt
      toast.success('日报已保存')
    } else {
      content.value = ''
      savedAt.value = null
      toast.success('已清除当日日报')
    }
    await loadWeekReports()
  } catch (error) {
    reportError(error)
  } finally {
    saving.value = false
  }
}

function draftFromTodos(): void {
  if (!canDraft.value) return
  if (content.value.trim() && !window.confirm('当前日报已有内容，用当日待办覆盖生成草稿？')) return
  const lines: string[] = []
  if (doneTodos.value.length > 0) {
    lines.push('已完成：')
    doneTodos.value.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }
  if (openTodos.value.length > 0) {
    if (lines.length) lines.push('')
    lines.push('未完成：')
    openTodos.value.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  }
  content.value = lines.join('\n')
}

watch(selectedDate, () => {
  void loadReport()
  void loadTodos()
  void loadWeekReports()
})

let refreshTimer: number | undefined
let unsubscribe: (() => void) | undefined

onMounted(() => {
  void loadAll()
  unsubscribe = subscribe('dailyReport:changed', () => {
    if (refreshTimer) window.clearTimeout(refreshTimer)
    refreshTimer = window.setTimeout(() => {
      void loadWeekReports()
    }, 100)
  })
})

onUnmounted(() => {
  if (refreshTimer) window.clearTimeout(refreshTimer)
  unsubscribe?.()
})
</script>

<style scoped>
.daily-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}
.daily-date-input {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
.daily-saved {
  font-size: 12px;
  color: var(--text-muted, #6b7280);
}
.daily-week-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 18px;
}
.daily-week-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 6px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.daily-week-day span {
  font-size: 11px;
  color: var(--text-muted, #6b7280);
}
.daily-week-day em {
  font-style: normal;
  font-size: 11px;
  color: var(--text-muted, #6b7280);
}
.daily-week-day.has-report {
  border-color: var(--primary, #2563eb);
}
.daily-week-day.has-report em {
  color: var(--primary, #2563eb);
}
.daily-week-day.is-selected {
  background: var(--primary-soft, #eff6ff);
}
.daily-week-day.is-today strong {
  color: var(--primary, #2563eb);
}
.daily-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 20px;
  align-items: start;
}
.daily-textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: 280px;
  padding: 14px 16px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  line-height: 1.8;
  resize: vertical;
}
.daily-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.daily-aside {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.daily-todo-list {
  list-style: none;
  margin: 10px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.daily-todo-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.5;
}
.daily-todo-list li.done span {
  text-decoration: line-through;
  color: var(--text-muted, #6b7280);
}
.daily-todo-empty {
  color: var(--text-muted, #6b7280);
}
.daily-hint {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--text-muted, #6b7280);
}
@media (max-width: 900px) {
  .daily-grid {
    grid-template-columns: 1fr;
  }
}
</style>
