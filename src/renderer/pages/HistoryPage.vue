<template>
  <section>
    <div class="page-intro">
      <div>
        <p class="eyebrow">历史归档</p>
        <h2>每一周，都有清晰收口</h2>
        <p>手写日报与待办、Agent 记录自动生成的日报按周汇总，随时可以回看。</p>
      </div>
      <RouterLink class="btn" to="/summary">
        <AppIcon name="calendar-days" size="sm" />回到本周
      </RouterLink>
    </div>

    <div v-if="store.state.loading && store.state.items.length === 0" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <EmptyState
      v-else-if="store.state.items.length === 0"
      title="还没有历史周汇总"
      description="保存日报、完成工作日的待办或提交 Agent 记录后，即可回看对应周汇总。"
    >
      <RouterLink class="btn btn-primary" to="/daily">去写每日日报</RouterLink>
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
              </span>
            </div>
          </div>
          <div class="history-stats">
            <span><b>{{ row.reportCount }}</b> 篇日报</span>
            <span class="tag" :class="{ 'tag-teal': isCurrent(row.weekStart) }">
              {{ isCurrent(row.weekStart) ? '本周' : '已归档' }}
            </span>
          </div>
          <time class="history-time">
            {{ formatDateTime(row.updatedAt) }}<br />最近更新
          </time>
          <span class="history-open">查看<AppIcon name="arrow-up-right" size="sm" /></span>
        </article>
      </div>
      <div class="note-actions">
        <span class="muted" style="font-size: 11px">共 {{ store.state.items.length }} 周</span>
        <span class="muted" style="font-size: 11px">自动日报随已完成待办和 Agent 工作记录更新</span>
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
import { formatDateTime, isoWeekNumber, shortDate } from '../utils/format'

const router = useRouter()
const store = useSummaryHistory()

function isCurrent(weekStart: string): boolean {
  return weekStart === currentWeekStart()
}

function openSummary(weekStart: string): void {
  void router.push({ path: '/summary', query: { weekStart } })
}
</script>
