<template>
  <div ref="menuRef" class="pet-context-menu" role="menu" :style="{ left: `${x}px`, top: `${y}px` }">
    <button type="button" class="menu-item" @click="select('menu-placeholder')">查看待办</button>
    <button type="button" class="menu-item" @click="select('menu-placeholder')">新增待办</button>
    <button type="button" class="menu-item" @click="select('menu-placeholder')">提醒设置</button>
    <div class="menu-sep"></div>
    <button type="button" class="menu-item" :disabled="!canAddPet" @click="select('menu-add-pet')">
      新增宠物
    </button>
    <button type="button" class="menu-item" @click="select('menu-hide-pet')">隐藏宠物</button>
    <button type="button" class="menu-item danger" @click="select('menu-quit')">退出</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { PetIntentType } from '../../shared/types'

defineProps<{ x: number; y: number; canAddPet: boolean }>()
const emit = defineEmits<{
  (event: 'select', type: PetIntentType): void
  (event: 'close'): void
}>()

const menuRef = ref<HTMLElement | null>(null)

function select(type: PetIntentType): void {
  emit('select', type)
  emit('close')
}

function onPointerDown(event: PointerEvent): void {
  if (menuRef.value && !menuRef.value.contains(event.target as Node)) emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  window.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.pet-context-menu {
  position: fixed;
  min-width: 110px;
  padding: 4px;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.22);
  display: flex;
  flex-direction: column;
  font-size: 12px;
  z-index: 10;
}

.menu-item {
  padding: 4px 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font-size: 12px;
  color: #1f2937;
}

.menu-item:hover:not(:disabled) {
  background: #eef4f8;
}

.menu-item:disabled {
  color: #9ca3af;
  cursor: not-allowed;
}

.menu-item.danger {
  color: #b91c1c;
}

.menu-sep {
  height: 1px;
  margin: 3px 0;
  background: #e5e7eb;
}
</style>
