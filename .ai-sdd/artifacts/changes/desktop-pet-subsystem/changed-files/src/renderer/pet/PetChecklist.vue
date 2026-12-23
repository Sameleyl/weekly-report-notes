<template>
  <div v-if="checklist" class="pet-checklist" role="dialog" aria-label="待办清单" @click.self="dismiss">
    <ul class="checklist-list">
      <li v-for="item in checklist.items" :key="item.id">
        <button type="button" class="checklist-item" @click="toggle(item.id)">
          <span class="checklist-content">{{ item.content }}</span>
          <span class="checklist-meta">
            {{ item.todoDate }}
            <span v-if="item.overdue" class="checklist-overdue">逾期</span>
          </span>
        </button>
      </li>
    </ul>
    <p v-if="checklist.truncated" class="checklist-hint">
      打开主窗口查看全部（共 {{ checklist.totalOpenCount }} 项）
    </p>
    <button type="button" class="checklist-close" @click="dismiss">关闭</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import type { PetChecklistView } from '../../shared/types'

defineProps<{ checklist: PetChecklistView | null }>()
const emit = defineEmits<{
  (event: 'toggle', todoId: string): void
  (event: 'dismiss'): void
}>()

function toggle(todoId: string): void {
  emit('toggle', todoId)
}

function dismiss(): void {
  emit('dismiss')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') dismiss()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.pet-checklist {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  box-sizing: border-box;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.2);
  overflow: auto;
  font-size: 11px;
}

.checklist-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.checklist-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  padding: 3px 4px;
  border: none;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font-size: 11px;
}

.checklist-item:hover {
  background: #eef4f8;
}

.checklist-content {
  color: #1f2937;
  word-break: break-all;
}

.checklist-meta {
  color: #6b7280;
  font-size: 10px;
}

.checklist-overdue {
  margin-left: 4px;
  color: #c2410c;
  font-weight: 600;
}

.checklist-hint {
  margin: 2px 0 0;
  color: #6b7280;
  font-size: 10px;
}

.checklist-close {
  margin-top: auto;
  align-self: flex-end;
  padding: 2px 8px;
  border: none;
  border-radius: 6px;
  background: #e5e7eb;
  font-size: 10px;
  cursor: pointer;
}
</style>
