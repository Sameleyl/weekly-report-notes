<template>
  <section class="summary-group">
    <div class="summary-group-head">
      <h3>{{ title }}</h3>
      <span class="count-badge" :class="{ pending: type === 'open' }">{{ items.length }}</span>
    </div>

    <template v-if="items.length">
      <article
        v-for="item in items"
        :key="item.todoId"
        class="summary-item"
        :class="{ pending: type === 'open' }"
      >
        <time>
          {{ dateOf(item) }}
          <br />
          {{ weekdayOf(item) }}
        </time>
        <AppIcon :name="type === 'done' ? 'check-circle-2' : 'circle-dashed'" />
        <p>{{ item.content }}</p>
      </article>
    </template>
    <div v-else class="inline-empty">
      <strong>{{ emptyTitle || (type === 'done' ? '本周还没有已完成记录' : '没有遗留待办') }}</strong>
      <span>{{
        emptyDescription ||
        (type === 'done' ? '完成一项待办后，它会自动归入这里。' : '这一周的工作已经收束，可以安心归档。')
      }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { SummaryItemDTO } from '../../shared/types'
import { shortDate, weekdayLabel } from '../utils/format'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  title: string
  items: SummaryItemDTO[]
  type: 'done' | 'open'
  todoDates?: Record<string, string>
  emptyTitle?: string
  emptyDescription?: string
}>()

function dateOf(item: SummaryItemDTO): string {
  const date = props.todoDates?.[item.todoId]
  return date ? shortDate(date) : '—'
}

function weekdayOf(item: SummaryItemDTO): string {
  const date = props.todoDates?.[item.todoId]
  return date ? weekdayLabel(date) : ''
}
</script>
