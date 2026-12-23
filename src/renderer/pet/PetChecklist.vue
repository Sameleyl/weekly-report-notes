<template>
  <div v-if="checklist" class="pet-todo-bubble" role="dialog" aria-label="未完成待办">
    <div class="todo-bubble-head">
      <span class="todo-bubble-title">待办</span>
      <span class="todo-bubble-count">{{ checklist.totalOpenCount }} 项未完成</span>
      <button class="todo-bubble-close" type="button" aria-label="关闭" title="关闭" @click="dismiss">×</button>
    </div>
    <ul class="todo-bubble-list">
      <li v-for="item in checklist.items" :key="item.id">
        <button
          class="todo-bubble-row"
          type="button"
          :title="item.content"
          :disabled="pendingId === item.id"
          @click="toggle(item.id)"
        >
          <span class="todo-checkbox" :class="{ 'is-pending': pendingId === item.id }" aria-hidden="true"></span>
          <span class="todo-text">{{ item.content }}</span>
          <span v-if="item.overdue" class="todo-overdue">逾期</span>
        </button>
      </li>
    </ul>
    <p v-if="checklist.truncated || checklist.totalOpenCount > checklist.items.length" class="todo-bubble-hint">
      还有 {{ checklist.totalOpenCount - checklist.items.length }} 项，打开主窗口查看全部
    </p>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { PetChecklistView } from '../../shared/types'

const props = defineProps<{ checklist: PetChecklistView | null }>()
const emit = defineEmits<{
  (event: 'toggle', todoId: string): void
  (event: 'dismiss'): void
}>()

const pendingId = ref<string | null>(null)

watch(
  () => props.checklist,
  () => {
    pendingId.value = null
  }
)

function toggle(todoId: string): void {
  if (pendingId.value) return
  pendingId.value = todoId
  emit('toggle', todoId)
}

function dismiss(): void {
  emit('dismiss')
}
</script>

<style scoped>
/* 对齐 dsh-pet 原生气泡：白色半透明圆泡 + 底部小尾巴 + 幼圆/圆体字体。 */
.pet-todo-bubble {
  position: absolute;
  left: 50%;
  top: 4px;
  transform: translateX(-50%);
  z-index: 5;
  width: max-content;
  min-width: 210px;
  max-width: 340px;
  box-sizing: content-box;
  padding: 10px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.92);
  color: #2b2b2b;
  font-family: 'YouYuan', '幼圆', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 15px;
  line-height: 1.5;
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.14),
    0 1px 3px rgba(0, 0, 0, 0.08);
  backdrop-filter: blur(6px);
  pointer-events: auto;
}

.pet-todo-bubble::after {
  content: '';
  position: absolute;
  left: var(--pet-tail-left, 50%);
  bottom: -7px;
  transform: translateX(-50%);
  border: 8px solid transparent;
  border-top-color: rgba(255, 255, 255, 0.92);
  border-bottom: none;
}

.todo-bubble-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.todo-bubble-title {
  font-weight: 700;
  font-size: 15px;
  color: #1f1f1f;
}

.todo-bubble-count {
  font-size: 12px;
  color: rgba(43, 43, 43, 0.55);
}

.todo-bubble-close {
  margin-left: auto;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: rgba(43, 43, 43, 0.08);
  color: rgba(43, 43, 43, 0.65);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  flex: none;
}

.todo-bubble-close:hover {
  background: rgba(43, 43, 43, 0.16);
}

.todo-bubble-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.todo-bubble-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding: 4px 2px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font: inherit;
  color: inherit;
}

.todo-bubble-row:hover:not(:disabled) {
  background: rgba(43, 43, 43, 0.06);
}

.todo-bubble-row:disabled {
  cursor: default;
  opacity: 0.7;
}

.todo-checkbox {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1.5px solid rgba(43, 43, 43, 0.5);
  background: rgba(255, 255, 255, 0.8);
  box-sizing: border-box;
}

.todo-checkbox.is-pending {
  background: #5aa8b8;
  border-color: #5aa8b8;
}

.todo-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.todo-overdue {
  flex: none;
  font-size: 11px;
  color: #c2410c;
  font-weight: 600;
}

.todo-bubble-hint {
  margin: 4px 0 0;
  font-size: 12px;
  color: rgba(43, 43, 43, 0.55);
}
</style>
