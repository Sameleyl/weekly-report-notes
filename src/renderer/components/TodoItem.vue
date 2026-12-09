<template>
  <article class="todo-row" :class="{ 'is-done': todo.status === 'done' }">
    <input
      v-if="!editing"
      class="todo-check"
      type="checkbox"
      :checked="todo.status === 'done'"
      :aria-label="`${todo.status === 'done' ? '标记为未完成' : '标记为已完成'}：${todo.content}`"
      @change="emit('toggle', todo)"
    />
    <span v-else class="todo-check" aria-hidden="true"></span>

    <div v-if="!editing" class="todo-copy">
      <p class="todo-text">{{ todo.content }}</p>
      <div class="todo-meta">
        <span v-if="context === 'all'">{{ shortDate(todo.todoDate) }} · {{ weekdayLabel(todo.todoDate) }}</span>
        <span v-else-if="todo.status === 'done' && todo.completedAt">完成于 {{ timeOf(todo.completedAt) }}</span>
        <span v-else>记录于 {{ timeOf(todo.createdAt) }}</span>
        <span class="tag" :class="{ 'tag-teal': todo.status === 'done' }">
          {{ todo.status === 'done' ? '已完成' : '待处理' }}
        </span>
      </div>
    </div>

    <div v-else class="edit-row">
      <input v-model="draft" class="input edit-input" type="text" maxlength="500" aria-label="编辑待办内容" @keyup.enter="save" @keyup.esc="cancel" />
      <button class="btn btn-primary" type="button" @click="save">保存</button>
      <button class="btn btn-quiet" type="button" @click="cancel">取消</button>
    </div>

    <div v-if="!editing" class="row-actions">
      <button class="icon-btn" type="button" title="编辑" aria-label="编辑待办" @click="startEdit">
        <AppIcon name="pencil" size="sm" />
      </button>
      <button class="icon-btn danger" type="button" title="删除" aria-label="删除待办" @click="emit('delete', todo)">
        <AppIcon name="trash-2" size="sm" />
      </button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { TodoDTO } from '../../shared/types'
import { toast } from '../api/toast'
import { shortDate, timeOf, weekdayLabel } from '../utils/format'
import AppIcon from './AppIcon.vue'

const props = withDefaults(defineProps<{ todo: TodoDTO; context?: 'today' | 'all' }>(), {
  context: 'today'
})

const emit = defineEmits<{
  toggle: [todo: TodoDTO]
  update: [payload: { id: string; content: string }]
  delete: [todo: TodoDTO]
}>()

const editing = ref(false)
const draft = ref('')

function startEdit(): void {
  editing.value = true
  draft.value = props.todo.content
}

function cancel(): void {
  editing.value = false
}

function save(): void {
  const content = draft.value.trim()
  if (!content) {
    toast.error('待办内容不能为空')
    return
  }
  if (draft.value.length > 500) {
    toast.error('待办内容不能超过 500 字')
    return
  }
  emit('update', { id: props.todo.id, content })
  editing.value = false
}
</script>
