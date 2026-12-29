<template>
  <section>
    <div v-if="store.state.mondayTip" class="banner">
      <span>上周暂无日报。保存手写日报、完成待办或提交 Agent 记录后，周汇总会自动更新。</span>
      <button class="btn btn-quiet" type="button" @click="store.state.mondayTip = false">知道了</button>
    </div>

    <div v-if="store.state.loading && !store.state.summary" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <template v-else-if="store.state.summary">
      <div class="summary-toolbar">
        <RouterLink class="text-link" to="/history"><AppIcon name="arrow-left" size="sm" />全部历史汇总</RouterLink>
        <div class="summary-actions">
          <RouterLink class="btn" :to="{ path: '/daily', query: { date: selectedDay } }">
            <AppIcon name="pencil" size="sm" />{{ selectedReport?.source === 'manual' ? '编辑当日日报' : '去写当日日报' }}
          </RouterLink>
          <button class="btn" type="button" @click="store.copy(selectedDay)">
            <AppIcon name="copy" size="sm" />复制当日日报
          </button>
          <button class="btn btn-primary" type="button" @click="store.copy()">
            <AppIcon name="copy" size="sm" />复制本周周报
          </button>
        </div>
      </div>

      <header class="summary-heading">
        <div>
          <p class="eyebrow">
            {{ isCurrentWeek ? '本周周报' : '历史周报' }} / 第 {{ weekNumber }} 周
          </p>
          <h2>{{ shortDate(selectedDay) }} {{ weekdayLabel(selectedDay) }}</h2>
          <p>
            {{ shortDate(store.state.summary.weekStart) }} — {{ shortDate(weekEnd) }} ·
            本周共 {{ store.state.summary.reportCount }} 篇日报 · 手写优先，未写则使用当天完成的待办及 Agent 记录
          </p>
        </div>
        <div class="generated-stamp">
          <strong>{{ isCurrentWeek ? '当前周' : '已归档' }}</strong>
          {{ store.state.summary.updatedAt ? `更新于 ${formatDateTime(store.state.summary.updatedAt)}` : '暂无日报' }}
        </div>
      </header>

      <div class="summary-layout">
        <aside class="binding-ruler" aria-label="五日日期选择">
          <p class="ruler-title">周一至周五</p>
          <div
            v-for="day in rulerDays"
            :key="day.date"
            class="ruler-day"
            :class="{ 'has-work': day.source !== null, 'is-future': day.future, 'is-selected': selectedDay === day.date }"
            role="button"
            tabindex="0"
            :aria-pressed="selectedDay === day.date"
            :title="`查看 ${day.short} ${day.label} 的日报`"
            @click="selectDay(day.date)"
            @keyup.enter="selectDay(day.date)"
          >
            <div>
              <strong>{{ day.label }}</strong>
              <span>{{ day.short }} · {{ sourceLabel(day.source) }}</span>
            </div>
          </div>
        </aside>

        <div class="summary-content">
          <div class="day-filter-bar">
            <span>当前查看：{{ shortDate(selectedDay) }} {{ weekdayLabel(selectedDay) }}</span>
            <RouterLink class="text-link" :to="{ path: '/daily', query: { date: selectedDay } }">
              {{ selectedReport?.source === 'manual' ? '编辑这篇日报' : '去写这篇日报' }}<AppIcon name="arrow-up-right" size="sm" />
            </RouterLink>
          </div>

          <section class="summary-group">
            <div class="summary-group-head">
              <h3>当日日报</h3>
              <span class="count-badge">{{ sourceLabel(selectedReport?.source ?? null) }}</span>
            </div>
            <article v-if="selectedReport?.content" class="daily-report-body">{{ selectedReport.content }}</article>
            <div v-else class="inline-empty">
              <strong>这一天还没有日报</strong>
              <span>这一天没有已保存的日报、已完成的待办或 Agent 记录。</span>
            </div>
          </section>

          <details class="copy-preview" @toggle="onPreviewToggle">
            <summary>点击预览并复制本周周报纯文本</summary>
            <pre>{{ copyPreview }}</pre>
          </details>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { addDays, currentWeekStart, isMonday, isValidDateString, todayLocal } from '../../shared/dateWeek'
import type { WeeklySummaryDayDTO } from '../../shared/types'
import AppIcon from '../components/AppIcon.vue'
import { useSummary } from '../stores/useSummary'
import { formatDateTime, isoWeekNumber, shortDate, weekdayLabel } from '../utils/format'

const route = useRoute()
function resolveWeekStart(value: unknown): string {
  return isValidDateString(value) && isMonday(value) ? value : currentWeekStart()
}
const store = useSummary(resolveWeekStart(route.query.weekStart))
watch(() => route.query.weekStart, value => {
  store.setWeekStart(resolveWeekStart(value))
})

const isCurrentWeek = computed(() => store.state.weekStart === currentWeekStart())
const weekEnd = computed(() => addDays(store.state.weekStart, 4))

/** 默认选中的日期：本周内取今天（夹到周一至周五），历史周取周五。 */
function defaultSelectedDay(weekStart: string): string {
  const today = todayLocal()
  const end = addDays(weekStart, 4)
  if (today < weekStart) return weekStart
  if (today > end) return end
  return today
}

const selectedDay = ref<string>(defaultSelectedDay(store.state.weekStart))
watch(
  () => store.state.weekStart,
  (weekStart) => {
    selectedDay.value = defaultSelectedDay(weekStart)
  }
)

const selectedReport = computed(() => {
  const summary = store.state.summary
  if (!summary) return null
  return summary.days.find((day) => day.date === selectedDay.value) ?? null
})

function sourceLabel(source: WeeklySummaryDayDTO['source']): string {
  return source === 'manual' ? '已填写' : source === 'auto' ? '自动生成' : '未填写'
}

function selectDay(date: string): void {
  selectedDay.value = date
}

function onPreviewToggle(event: Event): void {
  const details = event.target as HTMLDetailsElement
  if (details.open) void store.copy()
}

const weekNumber = computed(() => isoWeekNumber(store.state.weekStart))
const rulerDays = computed(() => {
  const summary = store.state.summary
  return Array.from({ length: 5 }, (_, index) => {
    const date = addDays(store.state.weekStart, index)
    const source = summary?.days.find((day) => day.date === date)?.source ?? null
    return {
      date,
      label: weekdayLabel(date),
      short: shortDate(date),
      source,
      future: isCurrentWeek.value && date > todayLocal()
    }
  })
})

const copyPreview = computed(() => {
  const summary = store.state.summary
  if (!summary) return ''
  const filled = summary.days.filter((day) => day.content !== null)
  if (filled.length === 0) return '（本周暂无日报）'
  return filled
    .map((day) => `【${shortDate(day.date)} ${weekdayLabel(day.date)}】\n${day.content}`)
    .join('\n\n')
})
</script>

<style scoped>
.daily-report-body {
  white-space: pre-wrap;
  line-height: 1.8;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 18px;
  font-size: 14px;
}
</style>
