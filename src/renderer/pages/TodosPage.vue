<template>
  <section>
    <div class="page-intro">
      <div>
        <p class="eyebrow">本地待办档案</p>
        <h2>每一条记录，都有归处</h2>
        <p>按创建时间、完成状态回看；补记时可以指定所属日期。</p>
      </div>
      <span class="tag tag-teal">{{ store.state.items.length }} 条当前结果</span>
    </div>

    <section class="filter-band" aria-label="时间范围筛选">
      <div class="segmented" aria-label="时间范围">
        <button
          v-for="option in rangeOptions"
          :key="option.value"
          type="button"
          :class="{ 'is-active': store.state.rangeKind === option.value }"
          @click="setRange(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="filter-right">
        <span class="inline-meta"><AppIcon name="filter" size="sm" />当前 {{ store.state.items.length }} 条</span>
      </div>
    </section>

    <div class="filter-custom">
      <label>
        <span class="field-label">开始时间</span>
        <input v-model="store.state.customStart" type="datetime-local" @change="onCustomChange" />
      </label>
      <label>
        <span class="field-label">结束时间</span>
        <input
          v-model="store.state.customEnd"
          type="datetime-local"
          :disabled="store.state.followNow"
          @change="onCustomChange"
        />
      </label>
      <label class="checkbox-line">
        <input v-model="store.state.followNow" type="checkbox" @change="onCustomChange" />
        结束时间跟随当前时刻
      </label>
      <span class="field-help">快捷范围与自定义范围均按待办的创建时间筛选，可精确到分钟。</span>
    </div>

    <div class="toolbar" style="margin-bottom: 10px">
      <div class="segmented" aria-label="完成状态">
        <button
          v-for="option in statusOptions"
          :key="option.value"
          type="button"
          :class="{ 'is-active': store.state.statusFilter === option.value }"
          @click="setStatus(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
      <p class="result-note" style="margin: 0">{{ resultNote }}</p>
    </div>

    <TodoInput
      date-editable
      button-text="补记"
      :date="store.state.date"
      placeholder="补记一条待办，所属日期取右侧选择"
      @submit="onCreate"
    />

    <div v-if="store.state.loading" class="skeleton-list" aria-busy="true">
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line"></span></div>
      <div class="skeleton-row"><span class="skeleton-dot"></span><span class="skeleton-line short"></span></div>
    </div>

    <div v-else class="todo-list">
      <TodoItem
        v-for="item in store.state.items"
        :key="item.id"
        :todo="item"
        context="all"
        @toggle="store.toggle"
        @update="onUpdate"
        @delete="onDelete"
      />
      <InlineEmpty
        v-if="store.state.items.length === 0"
        title="这个视角下没有待办"
        description="可以调整时间范围或完成状态；空结果不会清除已有记录。"
      >
        <button class="btn" type="button" @click="resetFilters">查看当天全部</button>
      </InlineEmpty>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { TodoDTO } from '../../shared/types'
import AppIcon from '../components/AppIcon.vue'
import InlineEmpty from '../components/InlineEmpty.vue'
import TodoInput from '../components/TodoInput.vue'
import TodoItem from '../components/TodoItem.vue'
import { useTodos, type RangeKind, type StatusFilter } from '../stores/useTodos'

const store = useTodos({ filter: 'all' })

const rangeOptions: { value: RangeKind; label: string }[] = [
  { value: 'today', label: '当天' },
  { value: '24h', label: '近24小时' },
  { value: '7d', label: '近7天' },
  { value: '14d', label: '近14天' },
  { value: '30d', label: '近30天' },
  { value: 'all', label: '全部' }
]

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '未完成' },
  { value: 'done', label: '已完成' }
]

const rangeLabel = computed(() => {
  if (store.state.rangeKind === 'custom') {
    const start = store.state.customStart ? store.state.customStart.replace('T', ' ') : '不限'
    const end = store.state.followNow
      ? '当前时刻'
      : store.state.customEnd
        ? store.state.customEnd.replace('T', ' ')
        : '不限'
    return `自定义 ${start} ~ ${end}`
  }
  return rangeOptions.find((option) => option.value === store.state.rangeKind)?.label ?? '当天'
})

const resultNote = computed(() => {
  const status =
    store.state.statusFilter === 'all' ? '全部状态' : store.state.statusFilter === 'done' ? '已完成' : '未完成'
  return `${rangeLabel.value} / ${status}`
})

function setRange(range: RangeKind): void {
  store.state.rangeKind = range
  void store.load()
}

function onCustomChange(): void {
  store.state.rangeKind = 'custom'
  void store.load()
}

function setStatus(status: StatusFilter): void {
  store.state.statusFilter = status
  void store.load()
}

function resetFilters(): void {
  store.state.rangeKind = 'today'
  store.state.statusFilter = 'all'
  void store.load()
}

async function onCreate(payload: { content: string; date?: string }): Promise<void> {
  await store.create(payload.content, payload.date)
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
