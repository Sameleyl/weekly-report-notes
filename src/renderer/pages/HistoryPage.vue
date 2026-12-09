<template>
  <section>
    <div class="page-intro">
      <div>
        <p class="eyebrow">每周归档</p>
        <h2>每一周，都有清晰收口</h2>
        <p>历史周保留生成时的完成状态与备注，不被之后的修改带走。</p>
      </div>
      <RouterLink class="btn" to="/summary">
        <AppIcon name="calendar-days" size="sm" />回到本周
      </RouterLink>
    </div>

    <div v-if="store.state.loading" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <EmptyState
      v-else-if="store.state.items.length === 0"
      title="还没有历史周汇总"
      description="第一次生成汇总后，这里会形成可回看的周档案。"
    >
      <RouterLink class="btn btn-primary" to="/summary">前往本周汇总</RouterLink>
    </EmptyState>

    <template v-else>
      <div class="history-list">
        <article
          v-for="row in store.state.items"
          :key="row.weekStart"
          class="history-row"
          @click="openSummary(row.weekStart)"
        >
          <div class="history-week">
            <AppIcon :name="isCurrent(row.weekStart) ? 'calendar-days' : 'archive'" />
            <div>
              <strong>{{ shortDate(row.weekStart) }} — {{ shortDate(row.weekEnd) }}</strong>
              <span>
                {{ row.weekStart.slice(0, 4) }} 年 · 第 {{ isoWeekNumber(row.weekStart) }} 周
                <template v-if="row.notePreview"> · 含备注</template>
              </span>
            </div>
          </div>
          <div class="history-stats">
            <span><b>{{ row.completedCount }}</b> 已完成</span>
            <span><b>{{ row.unfinishedCount }}</b> 未完成</span>
            <span class="tag" :class="{ 'tag-teal': isCurrent(row.weekStart) }">
              {{ isCurrent(row.weekStart) ? '本周' : '快照' }}
            </span>
          </div>
          <time class="history-time">
            {{ formatDateTime(row.generatedAt) }}<br />生成 · {{ generationTypeLabel(row.generationType) }}
          </time>
          <span class="history-open">查看<AppIcon name="arrow-up-right" size="sm" /></span>
        </article>
      </div>
      <div class="note-actions">
        <span class="muted" style="font-size: 11px">共 {{ store.state.items.length }} 周</span>
        <span class="muted" style="font-size: 11px">历史周不会被自动删除</span>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { currentWeekStart } from '../../shared/dateWeek'
import AppIcon from '../components/AppIcon.vue'
import EmptyState from '../components/EmptyState.vue'
import { useSummaryHistory } from '../stores/useSummary'
import { formatDateTime, isoWeekNumber, shortDate, generationTypeLabel } from '../utils/format'

const router = useRouter()
const store = useSummaryHistory()

function isCurrent(weekStart: string): boolean {
  return weekStart === currentWeekStart()
}

function openSummary(weekStart: string): void {
  void router.push({ path: '/summary', query: { weekStart } })
}
</script>
