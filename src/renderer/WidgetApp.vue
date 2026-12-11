<template>
  <div
    class="widget-window"
    :style="{ '--widget-bg': `rgba(255, 255, 255, ${(opacity / 100).toFixed(2)})` }"
    @contextmenu.prevent="openMenuAt($event)"
  >
    <header class="widget-top">
      <span class="widget-brand"><span class="widget-dot"></span>今日待办</span>
      <button
        class="icon-btn widget-collapse"
        type="button"
        title="收起为浮标"
        aria-label="收起为浮标"
        @click="collapseToPet"
      >
        <AppIcon name="minus" size="sm" />
      </button>
      <button class="icon-btn widget-add" type="button" title="新增待办" aria-label="新增待办" @click="startAdd">
        <AppIcon name="plus" size="sm" />
      </button>
      <button
        class="icon-btn widget-pin"
        :class="{ 'is-active': pinned }"
        type="button"
        :title="pinned ? '取消置顶' : '固定置顶'"
        :aria-pressed="pinned"
        aria-label="固定置顶"
        @click="togglePin"
      >
        <AppIcon name="pin" size="sm" />
      </button>
      <button
        class="icon-btn widget-more"
        type="button"
        title="组件菜单"
        aria-label="组件菜单"
        @click="toggleMenuFromButton"
      >
        <AppIcon name="ellipsis" size="sm" />
      </button>
    </header>

    <div ref="scrollRef" class="widget-body-scroll">
      <div v-if="error" class="widget-error" role="alert">
        待办暂时无法读取
        <button class="btn" type="button" style="min-height: 30px; margin-left: 8px" @click="reload">
          重新读取
        </button>
      </div>

      <div v-else-if="loading" class="widget-skeleton" aria-busy="true">
        <span class="skeleton-line"></span>
        <span class="skeleton-line"></span>
        <span class="skeleton-line short"></span>
      </div>

      <div v-else-if="isEmpty && !adding" class="widget-empty">
        <strong>当前没有待办</strong>
        <span>点标题右侧「＋」记下今天要做的第一件小事。</span>
      </div>

      <template v-else>
        <section v-if="adding || todayOpen.length" class="widget-group">
          <div class="widget-group-head"><span>今日待办</span><span class="widget-count">{{ todayOpen.length }}</span></div>
          <div v-if="adding" class="widget-row">
            <span class="todo-check" aria-hidden="true"></span>
            <input
              v-model="draft"
              class="widget-edit"
              placeholder="输入待办，回车添加"
              aria-label="新待办内容"
              @keyup.enter="commitDraft"
              @keyup.esc="cancelDraft"
              @blur="commitDraft"
            />
          </div>
          <div v-for="item in todayOpen" :key="item.id" class="widget-row">
            <input
              class="todo-check"
              type="checkbox"
              :checked="false"
              :aria-label="`标记完成：${item.content}`"
              @change="toggle(item)"
            />
            <input
              v-if="editingId === item.id"
              v-model="editText"
              class="widget-edit"
              aria-label="编辑待办"
              @keyup.enter="saveEdit(item)"
              @keyup.esc="cancelEdit"
              @blur="saveEdit(item)"
            />
            <div v-else class="widget-copy" @click="startEdit(item)">
              <p class="widget-text">{{ item.content }}</p>
              <span class="widget-date">今天</span>
            </div>
            <div v-if="editingId !== item.id" class="widget-actions">
              <button class="icon-btn" type="button" title="编辑" @click="startEdit(item)">
                <AppIcon name="pencil" size="sm" />
              </button>
              <button class="icon-btn danger" type="button" title="删除" @click="remove(item)">
                <AppIcon name="trash-2" size="sm" />
              </button>
            </div>
          </div>
        </section>

        <section v-if="historyOpen.length" class="widget-group">
          <div class="widget-group-head"><span>历史未完成</span><span class="widget-count">{{ historyOpen.length }}</span></div>
          <div v-for="item in historyOpen" :key="item.id" class="widget-row">
            <input
              class="todo-check"
              type="checkbox"
              :checked="false"
              :aria-label="`标记完成：${item.content}`"
              @change="toggle(item)"
            />
            <input
              v-if="editingId === item.id"
              v-model="editText"
              class="widget-edit"
              aria-label="编辑待办"
              @keyup.enter="saveEdit(item)"
              @keyup.esc="cancelEdit"
              @blur="saveEdit(item)"
            />
            <div v-else class="widget-copy" @click="startEdit(item)">
              <p class="widget-text">{{ item.content }}</p>
              <span class="widget-date">{{ shortDate(item.todoDate) }} · {{ weekdayLabel(item.todoDate) }}</span>
            </div>
            <div v-if="editingId !== item.id" class="widget-actions">
              <button class="icon-btn" type="button" title="编辑" @click="startEdit(item)">
                <AppIcon name="pencil" size="sm" />
              </button>
              <button class="icon-btn danger" type="button" title="删除" @click="remove(item)">
                <AppIcon name="trash-2" size="sm" />
              </button>
            </div>
          </div>
        </section>

        <section v-if="todayDone.length" class="widget-group">
          <button
            class="widget-collapse"
            type="button"
            :aria-expanded="!collapsed"
            @click="collapsed = !collapsed"
          >
            <AppIcon name="chevron-right" size="sm" />今日已完成（{{ todayDone.length }}）
          </button>
          <template v-if="!collapsed">
            <div v-for="item in todayDone" :key="item.id" class="widget-row is-done">
              <input
                class="todo-check"
                type="checkbox"
                :checked="true"
                :aria-label="`恢复未完成：${item.content}`"
                @change="toggle(item)"
              />
              <div class="widget-copy">
                <p class="widget-text">{{ item.content }}</p>
                <span class="widget-date" v-if="item.completedAt">完成于 {{ timeOf(item.completedAt) }}</span>
              </div>
              <div class="widget-actions">
                <button class="icon-btn danger" type="button" title="删除" @click="remove(item)">
                  <AppIcon name="trash-2" size="sm" />
                </button>
              </div>
            </div>
          </template>
        </section>
      </template>
    </div>

    <div
      v-if="menuOpen"
      class="ctx-menu"
      :style="{ left: `${menuX}px`, top: `${menuY}px` }"
      role="menu"
      aria-label="组件菜单"
    >
      <button class="ctx-item" type="button" role="menuitem" @click="hideWidget">
        <AppIcon name="eye-off" size="sm" />隐藏组件
      </button>
      <div class="ctx-opacity">
        <label><span>背景不透明度</span><span>{{ opacity }}%</span></label>
        <input type="range" min="40" max="100" step="2" :value="opacity" aria-label="背景不透明度" @input="onOpacity" />
      </div>
      <div class="ctx-sep"></div>
      <button class="ctx-item" type="button" role="menuitem" @click="openMain">
        <AppIcon name="app-window" size="sm" />打开主窗口
      </button>
      <button class="ctx-item" type="button" role="menuitem" @click="quitApp">
        <AppIcon name="log-out" size="sm" />退出应用
      </button>
    </div>

    <ToastHost />
    <IconSprite />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { todayLocal } from '../shared/dateWeek'
import type { TodoDTO } from '../shared/types'
import { api, reportError, subscribe } from './api/desktop'
import { toast } from './api/toast'
import AppIcon from './components/AppIcon.vue'
import IconSprite from './components/IconSprite.vue'
import ToastHost from './components/ToastHost.vue'
import { shortDate, timeOf, weekdayLabel } from './utils/format'

const items = ref<TodoDTO[]>([])
const loading = ref(true)
const error = ref(false)
const collapsed = ref(true)
const adding = ref(false)
const draft = ref('')
const editingId = ref<string | null>(null)
const editText = ref('')
const opacity = ref(94)
const pinned = ref(false)
const menuOpen = ref(false)
const menuX = ref(0)
const menuY = ref(0)
const scrollRef = ref<HTMLElement | null>(null)

const today = todayLocal()
const todayOpen = computed(() =>
  items.value.filter((item) => item.todoDate === today && item.status === 'open')
)
const historyOpen = computed(() =>
  items.value
    .filter((item) => item.todoDate < today && item.status === 'open')
    .sort((a, b) => (a.todoDate < b.todoDate ? -1 : a.todoDate > b.todoDate ? 1 : 0))
)
const todayDone = computed(() =>
  items.value.filter((item) => item.todoDate === today && item.status === 'done')
)
const isEmpty = computed(
  () => todayOpen.value.length === 0 && historyOpen.value.length === 0 && todayDone.value.length === 0
)

async function reload(): Promise<void> {
  loading.value = true
  error.value = false
  try {
    items.value = await api.listTodos({ filter: 'all' })
  } catch (err) {
    error.value = true
    reportError(err)
  } finally {
    loading.value = false
  }
}

function startAdd(): void {
  editingId.value = null
  adding.value = true
  draft.value = ''
  void nextTick(() => focusInput())
}

function commitDraft(): void {
  if (!adding.value) return
  const text = draft.value.trim()
  adding.value = false
  draft.value = ''
  if (!text) return
  void api
    .createTodo({ content: text })
    .then(reload)
    .catch((err) => {
      reportError(err)
      void reload()
    })
}

function cancelDraft(): void {
  adding.value = false
  draft.value = ''
}

function startEdit(item: TodoDTO): void {
  adding.value = false
  editingId.value = item.id
  editText.value = item.content
  void nextTick(() => focusInput(true))
}

function saveEdit(item: TodoDTO): void {
  if (editingId.value !== item.id) return
  const text = editText.value.trim()
  editingId.value = null
  if (!text) {
    toast.error('待办内容不能为空，已保留原文')
    return
  }
  if (text === item.content) return
  void api
    .updateTodo({ id: item.id, content: text })
    .then(reload)
    .catch((err) => {
      reportError(err)
      void reload()
    })
}

function cancelEdit(): void {
  editingId.value = null
}

async function toggle(item: TodoDTO): Promise<void> {
  try {
    await api.setTodoStatus({ id: item.id, completed: item.status === 'open' })
    await reload()
  } catch (err) {
    reportError(err)
    await reload()
  }
}

async function remove(item: TodoDTO): Promise<void> {
  try {
    await api.deleteTodo({ id: item.id })
    toast.success('待办已删除')
    await reload()
  } catch (err) {
    reportError(err)
  }
}

function focusInput(selectAll = false): void {
  const el = scrollRef.value?.querySelector<HTMLInputElement>('.widget-edit')
  if (el) {
    el.focus()
    if (selectAll) el.select()
  }
}

function openMenuAt(event: MouseEvent): void {
  placeMenu(event.clientX, event.clientY)
}

function toggleMenuFromButton(event: MouseEvent): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  placeMenu(rect.right - 190, rect.bottom + 6)
}

function placeMenu(x: number, y: number): void {
  menuX.value = Math.max(8, Math.min(x, window.innerWidth - 198))
  menuY.value = Math.max(8, Math.min(y, window.innerHeight - 210))
  menuOpen.value = true
}

function closeMenu(): void {
  menuOpen.value = false
}

async function onOpacity(event: Event): Promise<void> {
  const value = Number((event.target as HTMLInputElement).value)
  opacity.value = value
  try {
    await api.setWidgetState({ opacity: value })
  } catch (err) {
    reportError(err)
  }
}

async function togglePin(): Promise<void> {
  pinned.value = !pinned.value
  try {
    await api.setWidgetState({ pinned: pinned.value })
  } catch (err) {
    pinned.value = !pinned.value
    reportError(err)
  }
}

async function hideWidget(): Promise<void> {
  menuOpen.value = false
  try {
    await api.setWidgetState({ visible: false })
  } catch (err) {
    reportError(err)
  }
}

async function collapseToPet(): Promise<void> {
  menuOpen.value = false
  try {
    await api.setForm('pet')
  } catch (err) {
    reportError(err)
  }
}

async function openMain(): Promise<void> {
  menuOpen.value = false
  try {
    await api.openMainWindow()
  } catch (err) {
    reportError(err)
  }
}

async function quitApp(): Promise<void> {
  menuOpen.value = false
  try {
    await api.quitApp()
  } catch (err) {
    reportError(err)
  }
}

function onDocumentClick(event: MouseEvent): void {
  if (menuOpen.value) {
    const target = event.target as HTMLElement
    if (!target.closest('.ctx-menu') && !target.closest('.widget-more')) closeMenu()
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') closeMenu()
}

let off: (() => void) | undefined
onMounted(() => {
  void api
    .getWidgetState()
    .then((state) => {
      opacity.value = state.opacity
      pinned.value = state.pinned
    })
    .catch(() => undefined)
  void reload()
  off = subscribe('todo:changed', () => {
    void reload()
  })
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  off?.()
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>
