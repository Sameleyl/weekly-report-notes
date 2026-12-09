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
        <RouterLink class="text-link" to="/history"><AppIcon name="arrow-left" size="sm" />全部周汇总</RouterLink>
      </div>
      <EmptyState
        title="这一周尚未生成汇总"
        description="自动时点还未到达，或上一次调度未完成。手动生成会立即汇总本周待办。"
        icon="file-plus-2"
      >
        <button class="btn btn-primary" type="button" :disabled="store.state.generating" @click="store.generate()">
          <AppIcon name="file-plus-2" size="sm" />
          {{ store.state.generating ? '正在生成' : '生成周汇总' }}
        </button>
      </EmptyState>
    </template>

    <template v-else>
      <div class="summary-toolbar">
        <RouterLink class="text-link" to="/history"><AppIcon name="arrow-left" size="sm" />全部周汇总</RouterLink>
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
          <button class="btn btn-primary" type="button" @click="store.copy()">
            <AppIcon name="copy" size="sm" />复制整篇汇总
          </button>
        </div>
      </div>

      <header class="summary-heading">
        <div>
          <p class="eyebrow">
            第 {{ weekNumber }} 周 / {{ isCurrentWeek ? '进行中的工作周' : '已冻结的历史快照' }}
          </p>
          <h2>{{ shortDate(store.state.summary.weekStart) }} — {{ shortDate(store.state.summary.weekEnd) }}</h2>
          <p>
            {{ store.state.summary.weekStart.slice(0, 4) }} 年工作周 ·
            {{ isCurrentWeek ? '本周视图，随待办完成状态更新' : '历史快照，记录已冻结' }}
          </p>
        </div>
        <div class="generated-stamp">
          <strong>{{ isCurrentWeek ? '本周汇总' : '已归档' }}</strong>
          生成于 {{ formatDateTime(store.state.summary.generatedAt) }}
        </div>
      </header>

      <div class="summary-layout">
        <aside class="binding-ruler" aria-label="五日装订尺">
          <p class="ruler-title">周一至周五</p>
          <div
            v-for="day in rulerDays"
            :key="day.date"
            class="ruler-day"
            :class="{ 'has-work': day.count > 0, 'is-future': day.future, 'is-selected': selectedDay === day.date }"
            role="button"
            tabindex="0"
            :aria-pressed="selectedDay === day.date"
            :title="`查看 ${day.short} ${day.label} 的待办`"
            @click="toggleDay(day.date)"
            @keyup.enter="toggleDay(day.date)"
          >
            <div>
              <strong>{{ day.label }}</strong>
              <span>{{ day.short }} · {{ day.count }} 项</span>
            </div>
          </div>
        </aside>

        <div class="summary-content">
          <div v-if="selectedDay" class="day-filter-bar">
            <span>当前查看：{{ shortDate(selectedDay) }} {{ weekdayLabel(selectedDay) }}</span>
            <button class="text-link" type="button" @click="selectedDay = null">查看整周</button>
          </div>
          <SummaryGroup
            title="本周完成"
            type="done"
            :items="visibleCompleted"
            :todo-dates="store.state.todoDates"
            :empty-title="selectedDay ? '该日没有已完成记录' : undefined"
            :empty-description="selectedDay ? '切换到其他日期，或查看整周。' : undefined"
          />
          <SummaryGroup
            title="未完成"
            type="open"
            :items="visibleUnfinished"
            :todo-dates="store.state.todoDates"
            :empty-title="selectedDay ? '该日没有未完成记录' : undefined"
            :empty-description="selectedDay ? '切换到其他日期，或查看整周。' : undefined"
          />

          <form class="note-section" novalidate @submit.prevent="store.saveNote()">
            <div class="note-head">
              <h3>本周备注</h3>
              <span class="note-counter" :class="{ 'is-over': store.state.noteDraft.length > 2000 }">
                {{ store.state.noteDraft.length }} / 2000
              </span>
            </div>
            <textarea
              v-model="store.state.noteDraft"
              class="textarea"
              maxlength="2000"
              placeholder="记下本周结论、风险或下周需要延续的事项"
            ></textarea>
            <div class="note-actions">
              <span class="field-help">备注保存在本周汇总中；历史周保存后仍属于该周快照。</span>
              <button
                class="btn btn-primary"
                type="submit"
                :disabled="
                  store.state.savingNote ||
                  store.state.noteDraft === store.state.summary.note ||
                  store.state.noteDraft.length > 2000
                "
              >
                <AppIcon name="save" size="sm" />
                {{ store.state.savingNote ? '正在保存' : '保存备注' }}
              </button>
            </div>
          </form>

          <details class="copy-preview" @toggle="onPreviewToggle">
            <summary>点击预览并复制纯文本</summary>
            <pre>{{ copyPreview }}</pre>
          </details>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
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
const selectedDay = ref<string | null>(null)

const visibleCompleted = computed(() => {
  const summary = store.state.summary
  if (!summary) return []
  if (!selectedDay.value) return summary.completed
  return summary.completed.filter((item) => store.state.todoDates[item.todoId] === selectedDay.value)
})

const visibleUnfinished = computed(() => {
  const summary = store.state.summary
  if (!summary) return []
  if (!selectedDay.value) return summary.unfinished
  return summary.unfinished.filter((item) => store.state.todoDates[item.todoId] === selectedDay.value)
})

function toggleDay(date: string): void {
  selectedDay.value = selectedDay.value === date ? null : date
}

function onPreviewToggle(event: Event): void {
  const details = event.target as HTMLDetailsElement
  if (details.open) void store.copy()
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
  const lines: string[] = ['【本周已完成】']
  if (!summary.completed.length) lines.push('（无）')
  else summary.completed.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  lines.push('', '【本周未完成】')
  if (!summary.unfinished.length) lines.push('（无）')
  else summary.unfinished.forEach((item, index) => lines.push(`${index + 1}. ${item.content}`))
  if (summary.note.trim()) lines.push('', '【备注】', summary.note)
  return lines.join('\n')
})
</script>
