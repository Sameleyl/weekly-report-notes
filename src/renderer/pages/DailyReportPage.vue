<template>
  <section>
    <div class="page-intro">
      <div>
        <h2>每日日报</h2>
        <p>未填写时，周汇总使用当日完成的待办及 Agent 工作记录；手写日报优先。</p>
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
        :class="{ 'has-report': day.source !== null, 'is-selected': day.date === selectedDate, 'is-today': day.date === today }"
        @click="selectDate(day.date)"
      >
        <strong>{{ day.label }}</strong>
        <span>{{ day.short }}</span>
        <em>{{ day.source === 'manual' ? '已写' : day.source === 'auto' ? '自动' : '未写' }}</em>
      </button>
    </div>

    <div class="daily-grid">
      <section class="daily-editor" aria-label="日报编辑">
        <div class="section-heading">
          <h2>{{ shortDate(selectedDate) }} {{ weekdayLabel(selectedDate) }} 日报</h2>
          <span>最多 5000 字，留空保存会清除手写内容并恢复自动日报</span>
        </div>
        <textarea
          v-model="content"
          class="daily-textarea"
          rows="14"
          placeholder="写下今天完成的事、进展与明日计划……"
          aria-label="日报内容"
          :disabled="!readyToEdit || loading || saving"
        ></textarea>
        <div class="daily-actions">
          <button class="btn btn-primary" type="button" :disabled="!readyToEdit || saving || loading" @click="save">
            <AppIcon name="save" size="sm" />{{ saving ? '保存中…' : '保存日报' }}
          </button>
          <button class="btn" type="button" :disabled="!canDraft" @click="draftFromTodos">
            <AppIcon name="list-checks" size="sm" />从当天计划生成草稿
          </button>
        </div>
        <section v-if="agentContext?.draft" class="copy-preview">
          <h3>AI 润色草稿</h3>
          <p v-if="agentContext.draftStale" class="daily-hint">草稿生成后记录已变化，请让 Agent 重新整理。</p>
          <pre>{{ agentContext.draft.content }}</pre>
          <button class="btn" type="button" :disabled="!readyToEdit || saving || loading || agentLoading || agentFailed || agentContext.draftStale" @click="adoptAgentDraft">采纳到编辑区</button>
        </section>
        <details v-if="autoReport && !savedAt" class="copy-preview">
          <summary>查看周汇总中自动生成的日报</summary>
          <pre>{{ autoReport }}</pre>
          <button class="btn" type="button" :disabled="loading || saving" @click="adoptAutoReport">
            填入编辑区
          </button>
        </details>
      </section>

      <aside class="daily-aside" aria-label="当天计划的待办">
        <section class="aside-section">
          <p class="aside-kicker">当天计划的待办</p>
          <h3>完成 {{ doneTodos.length }} 项 · 未完成 {{ openTodos.length }} 项</h3>
          <div v-if="todosLoading" class="skeleton-list" aria-busy="true">
            <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
          </div>
          <p v-else-if="todosFailed" class="daily-hint">
            待办加载失败，<button class="btn btn-quiet" type="button" @click="loadTodos">重试</button>
          </p>
          <template v-else>
            <ul class="daily-todo-list">
              <li v-for="todo in sortedTodos" :key="todo.id" :class="{ done: todo.status === 'done' }">
                <AppIcon :name="todo.status === 'done' ? 'check-circle-2' : 'circle-dashed'" size="sm" />
                <span>{{ todo.content }}</span>
              </li>
              <li v-if="sortedTodos.length === 0" class="daily-todo-empty">这一天没有待办记录</li>
            </ul>
            <p class="daily-hint">这里按计划日期列出待办；周汇总的自动日报按实际完成日期生成。</p>
          </template>
        </section>
        <section class="aside-section">
          <p class="aside-kicker">Agent 工作记录 · MCP</p>
          <h3>{{ agentContext?.logs.length ?? 0 }} 条</h3>
          <p v-if="agentLoading" class="daily-hint">正在加载…</p>
          <p v-else-if="agentFailed" class="daily-hint">加载失败，<button class="btn btn-quiet" type="button" @click="loadAgentContext">重试</button></p>
          <p v-else-if="!agentContext?.logs.length" class="daily-hint">在设置中连接 Claude Code 或 TRAE，工作摘要会显示在这里。</p>
          <ul v-else class="daily-todo-list agent-log-list">
            <li v-for="log in agentContext.logs" :key="log.id">
              <div>
                <strong>{{ log.project }} · {{ log.source }}</strong>
                <p>{{ log.content }}</p>
                <button class="btn btn-quiet" type="button" :disabled="agentRemoving" @click="removeAgentLog(log.id)">移除</button>
              </div>
            </li>
          </ul>
          <RouterLink class="text-link" to="/settings">配置 MCP</RouterLink>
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
import type { AgentDailyContextDTO, TodoDTO, WeeklySummaryDTO } from '../../shared/types'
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
const loadedDate = ref<string | null>(null)
const todos = ref<TodoDTO[]>([])
const loadedTodosDate = ref<string | null>(null)
const todosLoading = ref(false)
const todosFailed = ref(false)
const weekSummary = ref<WeeklySummaryDTO | null>(null)
const agentContext = ref<AgentDailyContextDTO | null>(null)
const agentLoading = ref(false)
const agentFailed = ref(false)
const agentRemoving = ref(false)
let agentRequest = 0

async function loadAgentContext(): Promise<void> {
  const date = selectedDate.value
  const request = ++agentRequest
  if (agentContext.value?.date !== date) agentContext.value = null
  agentFailed.value = false
  if (!isValidDateString(date) || date > todayLocal()) { agentLoading.value = false; return }
  agentLoading.value = true
  try {
    const result = await api.getAgentContext(date)
    if (request === agentRequest && date === selectedDate.value) agentContext.value = result
  } catch {
    if (request === agentRequest && date === selectedDate.value) { agentFailed.value = true; agentContext.value = null }
  } finally { if (request === agentRequest) agentLoading.value = false }
}
async function removeAgentLog(id: string): Promise<void> {
  const date = selectedDate.value
  if (agentRemoving.value || !window.confirm('移除这条工作记录？不影响手写日报。')) return
  agentRemoving.value = true
  try { await api.removeAgentLog(date, id); if (date === selectedDate.value) await loadAgentContext() }
  catch (error) { reportError(error) }
  finally { agentRemoving.value = false }
}
function adoptAgentDraft(): void {
  const context = agentContext.value
  if (!context?.draft || context.draftStale || context.date !== selectedDate.value || !readyToEdit.value || loading.value || saving.value || agentLoading.value || agentFailed.value) return
  if (content.value.trim() && !window.confirm('用 AI 草稿覆盖当前编辑区？保存后才会更新正式日报。')) return
  content.value = context.draft.content
}

const weekStart = computed(() => weekStartOf(isValidDateString(selectedDate.value) ? selectedDate.value : today))
const readyToEdit = computed(() => loadedDate.value === selectedDate.value)
const currentTodos = computed(() => loadedTodosDate.value === selectedDate.value ? todos.value : [])
const doneTodos = computed(() => currentTodos.value.filter((item) => item.status === 'done'))
const openTodos = computed(() => currentTodos.value.filter((item) => item.status === 'open'))
const sortedTodos = computed(() => [...doneTodos.value, ...openTodos.value])
const canDraft = computed(() => readyToEdit.value && !loading.value && !todosLoading.value && !saving.value && currentTodos.value.length > 0)
const autoReport = computed(() => {
  const item = weekSummary.value?.days.find((day) => day.date === selectedDate.value)
  return item?.source === 'auto' ? item.content : null
})
const savedLabel = computed(() => {
  if (!savedAt.value) return ''
  const date = new Date(savedAt.value)
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `已保存 ${hh}:${mm}`
})

const weekDays = computed(() => {
  const start = weekStart.value
  const labels = ['周一', '周二', '周三', '周四', '周五']
  return labels.map((label, index) => {
    const date = addDays(start, index)
    return {
      date,
      label,
      short: shortDate(date),
      source: weekSummary.value?.days.find((day) => day.date === date)?.source ?? null,
      isToday: date === today
    }
  })
})

let reportRequest = 0
let todosRequest = 0
let summaryRequest = 0

async function loadReport(): Promise<void> {
  const date = selectedDate.value
  const request = ++reportRequest
  loading.value = true
  loadedDate.value = null
  savedAt.value = null
  content.value = ''
  try {
    const report = await api.getDailyReport({ date })
    if (request !== reportRequest || date !== selectedDate.value) return
    content.value = report?.content ?? ''
    savedAt.value = report?.updatedAt ?? null
    loadedDate.value = date
  } catch (error) {
    reportError(error)
  } finally {
    if (request === reportRequest) loading.value = false
  }
}

async function loadTodos(): Promise<void> {
  const date = selectedDate.value
  const request = ++todosRequest
  loadedTodosDate.value = null
  todos.value = []
  todosFailed.value = false
  if (!isValidDateString(date)) {
    todosLoading.value = false
    return
  }
  todosLoading.value = true
  try {
    const list = await api.listTodos({ filter: 'day', date })
    if (request !== todosRequest || date !== selectedDate.value) return
    todos.value = list
    loadedTodosDate.value = date
  } catch (error) {
    if (request !== todosRequest || date !== selectedDate.value) return
    todosFailed.value = true
    reportError(error)
  } finally {
    if (request === todosRequest) todosLoading.value = false
  }
}

async function loadWeekSummary(): Promise<void> {
  const start = weekStart.value
  const request = ++summaryRequest
  try {
    const summary = await api.getSummary({ weekStart: start })
    if (request === summaryRequest && start === weekStart.value) weekSummary.value = summary
  } catch (error) {
    reportError(error)
  }
}

async function loadAll(): Promise<void> {
  await Promise.all([loadReport(), loadTodos(), loadWeekSummary(), loadAgentContext()])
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
  if (!readyToEdit.value || saving.value || loading.value) return
  const date = selectedDate.value
  const request = reportRequest
  saving.value = true
  try {
    const report = await api.saveDailyReport({ date, content: content.value })
    if (date !== selectedDate.value || request !== reportRequest) {
      await loadWeekSummary()
      return
    }
    if (report) {
      content.value = report.content
      savedAt.value = report.updatedAt
      toast.success('日报已保存')
    } else {
      content.value = ''
      savedAt.value = null
      toast.success('已清除手写日报')
    }
    await loadWeekSummary()
  } catch (error) {
    reportError(error)
  } finally {
    saving.value = false
  }
}

function adoptAutoReport(): void {
  if (!autoReport.value || !readyToEdit.value || loading.value || saving.value) return
  if (content.value.trim() && !window.confirm('用自动生成的日报覆盖当前编辑内容？')) return
  content.value = autoReport.value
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
  if (isValidDateString(selectedDate.value)) void loadAll()
})

let refreshTimer: number | undefined
const unsubscribes: Array<() => void> = []

function scheduleRefresh(reloadTodos: boolean): void {
  if (reloadTodos) void loadTodos()
  void loadAgentContext()
  if (refreshTimer) window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => { void loadWeekSummary() }, 100)
}

onMounted(() => {
  void loadAll()
  unsubscribes.push(subscribe('dailyReport:changed', () => scheduleRefresh(false)))
  unsubscribes.push(subscribe('todo:changed', () => scheduleRefresh(true)))
})

onUnmounted(() => {
  if (refreshTimer) window.clearTimeout(refreshTimer)
  unsubscribes.forEach((off) => off())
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
.agent-log-list li p { white-space: pre-wrap; overflow-wrap: anywhere; margin: 4px 0; }
.agent-log-list li > div { min-width: 0; width: 100%; }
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
