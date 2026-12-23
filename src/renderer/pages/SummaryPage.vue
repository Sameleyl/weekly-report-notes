<template>
  <section>
    <div v-if="store.state.mondayTip" class="banner">
      <span>上周汇总未生成，跨周后无法准确重建。如需上周内容，请在当周及时生成。</span>
      <button class="btn btn-quiet" type="button" @click="store.state.mondayTip = false">知道了</button>
    </div>

    <div v-if="store.state.loading" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <template v-else-if="!store.state.summary">
      <div class="summary-toolbar">
        <RouterLink class="text-link" to="/history"><AppIcon name="arrow-left" size="sm" />全部历史汇总</RouterLink>
      </div>
      <EmptyState
        title="这一周尚未生成汇总"
        description="生成后可按日期查看当天干了什么、还有什么没干。手动生成会立即汇总本周待办。"
        icon="file-plus-2"
      >
        <button class="btn btn-primary" type="button" :disabled="store.state.generating" @click="store.generate()">
          <AppIcon name="file-plus-2" size="sm" />
          {{ store.state.generating ? '正在生成' : '生成汇总' }}
        </button>
      </EmptyState>
    </template>

    <template v-else>
      <div class="summary-toolbar">
        <RouterLink class="text-link" to="/history"><AppIcon name="arrow-left" size="sm" />全部历史汇总</RouterLink>
        <div class="summary-actions">
          <button
            v-if="isCurrentWeek"
            class="btn"
            type="button"
            :disabled="store.state.generating"
            @click="store.generate()"
          >
            <AppIcon name="refresh-cw" size="sm" />
            {{ store.state.generating ? '正在生成' : '重新汇总' }}
          </button>
          <button class="btn btn-primary" type="button" @click="store.copy(selectedDay)">
            <AppIcon name="copy" size="sm" />复制当日总结
          </button>
        </div>
      </div>

      <header class="summary-heading">
        <div>
          <p class="eyebrow">
            {{ isCurrentWeek ? '本周每日总结' : '历史每日总结' }} / 第 {{ weekNumber }} 周
          </p>
          <h2>{{ shortDate(selectedDay) }} {{ weekdayLabel(selectedDay) }}</h2>
          <p>
            {{ shortDate(store.state.summary.weekStart) }} — {{ shortDate(weekEnd) }} ·
            点击左侧日期切换查看当天完成与未完成
          </p>
        </div>
        <div class="generated-stamp">
          <strong>{{ isCurrentWeek ? '当前周' : '已归档' }}</strong>
          生成于 {{ formatDateTime(store.state.summary.generatedAt) }}
        </div>
      </header>

      <div class="summary-layout">
        <aside class="binding-ruler" aria-label="五日日期选择">
          <p class="ruler-title">周一至周五</p>
          <div
            v-for="day in rulerDays"
            :key="day.date"
            class="ruler-day"
            :class="{ 'has-work': day.count > 0, 'is-future': day.future, 'is-selected': selectedDay === day.date }"
            role="button"
            tabindex="0"
            :aria-pressed="selectedDay === day.date"
            :title="`查看 ${day.short} ${day.label} 的总结`"
            @click="selectDay(day.date)"
            @keyup.enter="selectDay(day.date)"
          >
            <div>
              <strong>{{ day.label }}</strong>
              <span>{{ day.short }} · {{ day.count }} 项</span>
            </div>
          </div>
        </aside>

        <div class="summary-content">
          <div class="day-filter-bar">
            <span>当前查看：{{ shortDate(selectedDay) }} {{ weekdayLabel(selectedDay) }}</span>
          </div>
          <SummaryGroup
            title="当日完成"
            type="done"
            :items="visibleCompleted"
            :todo-dates="store.state.todoDates"
            empty-title="该日没有已完成记录"
            empty-description="切换到其他日期，或在今日待办里勾选完成项。"
          />
          <SummaryGroup
            title="当日未完成"
            type="open"
            :items="visibleUnfinished"
            :todo-dates="store.state.todoDates"
            empty-title="该日没有未完成记录"
            empty-description="这一天的事项已全部完成。"
          />

          <details class="copy-preview" @toggle="onPreviewToggle">
            <summary>点击预览并复制当日纯文本</summary>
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
import { addDays, currentWeekStart, todayLocal } from '../../shared/dateWeek'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import SummaryGroup from '../components/SummaryGroup.vue'
import { useSummary } from '../stores/useSummary'
import { formatDateTime, isoWeekNumber, shortDate, weekdayLabel } from '../utils/format'

const route = useRoute()
const initialWeekStart = typeof route.query.weekStart === 'string' ? route.query.weekStart : undefined
const store = useSummary(initialWeekStart)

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

const visibleCompleted = computed(() => {
  const summary = store.state.summary
  if (!summary) return []
  return summary.completed.filter((item) => store.state.todoDates[item.todoId] === selectedDay.value)
})

const visibleUnfinished = computed(() => {
  const summary = store.state.summary
  if (!summary) return []
  return summary.unfinished.filter((item) => store.state.todoDates[item.todoId] === selectedDay.value)
})

function selectDay(date: string): void {
  selectedDay.value = date
}

function onPreviewToggle(event: Event): void {
  const details = event.target as HTMLDetailsElement
  if (details.open) void store.copy(selectedDay.value)
}

const weekNumber = computed(() => isoWeekNumber(store.state.weekStart))
const rulerDays = computed(() => {
  const summary = store.state.summary
  const items = summary ? [...summary.completed, ...summary.unfinished] : []
  return Array.from({ length: 5 }, (_, index) => {
    const date = addDays(store.state.weekStart, index)
    const count = items.filter((item) => store.state.todoDates[item.todoId] === date).length
    return {
      date,
      label: weekdayLabel(date),
      short: shortDate(date),
      count,
      future: isCurrentWeek.value && date > todayLocal()
    }
  })
})

const copyPreview = computed(() => {
  const summary = store.state.summary
  if (!summary) return ''
  const dayLabel = `${shortDate(selectedDay.value)} ${weekdayLabel(selectedDay.value)}`
  const lines: string[] = [`【${dayLabel} 已完成】`]
  if (!visibleCompleted.value.length) lines.push('（无）')
  else visibleCompleted.value.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  lines.push('', `【${dayLabel} 未完成】`)
  if (!visibleUnfinished.value.length) lines.push('（无）')
  else visibleUnfinished.value.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  return lines.join('\n')
})
</script>
