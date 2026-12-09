<template>
  <section>
    <div class="page-intro">
      <div>
        <p class="eyebrow">本地待办档案</p>
        <h2>每一条记录，都有归处</h2>
        <p>按日期或完成状态回看；补记时可以指定所属日期。</p>
      </div>
      <span class="tag tag-teal">{{ store.state.items.length }} 条当前结果</span>
    </div>

    <section class="filter-band" aria-label="待办筛选">
      <div style="display: flex; gap: 14px; flex-wrap: wrap; align-items: center">
        <div class="segmented" aria-label="日期范围">
          <button type="button" :class="{ 'is-active': store.state.filter === 'day' }" @click="setFilter('day')">
            按日期
          </button>
          <button type="button" :class="{ 'is-active': store.state.filter === 'all' }" @click="setFilter('all')">
            全部日期
          </button>
        </div>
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
      </div>
      <div class="filter-right">
        <label v-if="store.state.filter === 'day'" class="date-field">
          <AppIcon name="calendar-days" size="sm" />
          <span class="sr-only">筛选日期</span>
          <input v-model="store.state.date" type="date" @change="store.load()" />
        </label>
        <span class="inline-meta"><AppIcon name="filter" size="sm" />当前 {{ store.state.items.length }} 条</span>
      </div>
    </section>

    <TodoInput
      date-editable
      button-text="补记"
      :date="store.state.date"
      placeholder="补记一条待办，所属日期取左侧选择"
      @submit="onCreate"
    />

    <p class="result-note">{{ resultNote }}</p>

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
        description="可以切换日期或状态；空结果不会清除已有记录。"
      >
        <button class="btn" type="button" @click="resetFilters">查看全部记录</button>
      </InlineEmpty>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { chineseDate, weekdayLabel } from '../utils/format'
import type { TodoDTO } from '../../shared/types'
import AppIcon from '../components/AppIcon.vue'
import InlineEmpty from '../components/InlineEmpty.vue'
import TodoInput from '../components/TodoInput.vue'
import TodoItem from '../components/TodoItem.vue'
import { useTodos, type TodoFilter, type StatusFilter } from '../stores/useTodos'

const store = useTodos({ filter: 'day' })

const statusOptions: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'open', label: '未完成' },
  { value: 'done', label: '已完成' }
]

const resultNote = computed(() => {
  const range = store.state.filter === 'day' ? `${chineseDate(store.state.date)} · ${weekdayLabel(store.state.date)}` : '全部日期'
  const status =
    store.state.statusFilter === 'all' ? '全部状态' : store.state.statusFilter === 'done' ? '已完成' : '未完成'
  return `${range} / ${status}`
})

function setFilter(filter: TodoFilter): void {
  store.state.filter = filter
  void store.load()
}

function setStatus(status: StatusFilter): void {
  store.state.statusFilter = status
  void store.load()
}

function resetFilters(): void {
  store.state.filter = 'all'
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
