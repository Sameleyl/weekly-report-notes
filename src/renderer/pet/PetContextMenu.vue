<template>
  <div ref="menuRef" class="pet-context-menu" role="menu" :style="menuStyle">
    <button type="button" class="menu-item" :disabled="!canAddPet" @click="select('menu-add-pet')">
      新增宠物
    </button>
    <button type="button" class="menu-item" :disabled="!canRemovePet" @click="select('menu-remove-pet')">
      移除该宠物
    </button>
    <button type="button" class="menu-item" @click="select('menu-hide-pet')">隐藏宠物</button>
    <div class="menu-sep"></div>
    <button type="button" class="menu-item menu-toggle" @click="showDock = !showDock">
      贴边 <span class="menu-arrow">{{ showDock ? '▾' : '▸' }}</span>
    </button>
    <template v-if="showDock">
      <button
        v-for="option in DOCK_OPTIONS"
        :key="option.edge"
        type="button"
        class="menu-item menu-sub-item"
        :disabled="dock === option.edge"
        @click="select(option.intent)"
      >
        {{ option.label }}
      </button>
    </template>
    <button v-if="dock" type="button" class="menu-item" @click="select('menu-undock')">离开边缘</button>
    <template v-if="actionGroups.length">
      <div class="menu-sep"></div>
      <button type="button" class="menu-item menu-toggle" @click="showActions = !showActions">
        动作 <span class="menu-arrow">{{ showActions ? '▾' : '▸' }}</span>
      </button>
      <div v-if="showActions" class="menu-actions">
        <template v-for="group in actionGroups" :key="group.group">
          <button
            type="button"
            class="menu-item menu-group-toggle"
            @click="toggleGroup(group.group)"
          >
            <span class="menu-group-name">{{ group.group }}</span>
            <span class="menu-group-count">{{ group.animations.length }}</span>
            <span class="menu-arrow">{{ expandedGroup === group.group ? '▾' : '▸' }}</span>
          </button>
          <template v-if="expandedGroup === group.group">
            <button
              v-for="anim in group.animations"
              :key="anim.id"
              type="button"
              class="menu-item menu-sub-item"
              @click="chooseAction(anim.id)"
            >
              {{ anim.id }}
            </button>
          </template>
        </template>
      </div>
    </template>
    <div class="menu-sep"></div>
    <button type="button" class="menu-item danger" @click="select('menu-quit')">退出应用</button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { PetDockEdge, PetIntentType, PetPackActionGroup } from '../../shared/types'

const DOCK_OPTIONS: ReadonlyArray<{ edge: PetDockEdge; intent: PetIntentType; label: string }> = [
  { edge: 'left', intent: 'menu-dock-left', label: '靠左边' },
  { edge: 'right', intent: 'menu-dock-right', label: '靠右边' },
  { edge: 'bottom', intent: 'menu-dock-bottom', label: '靠底部' }
]

const props = defineProps<{
  x: number
  y: number
  canAddPet: boolean
  canRemovePet: boolean
  actionGroups: PetPackActionGroup[]
  dock: PetDockEdge | null
}>()
const emit = defineEmits<{
  (event: 'select', type: PetIntentType): void
  (event: 'action', animationId: string): void
  (event: 'close'): void
}>()

const menuRef = ref<HTMLElement | null>(null)
const showActions = ref(false)
const showDock = ref(false)
const expandedGroup = ref<string | null>(null)

/** 菜单限制在宠物窗口内，避免靠边时被窗口裁切点不到。 */
const menuStyle = computed(() => {
  const width = typeof window !== 'undefined' ? window.innerWidth : 462
  const height = typeof window !== 'undefined' ? window.innerHeight : 462
  const maxHeight = Math.min(360, height - 8)
  const menuWidth = 180
  const left = Math.max(4, Math.min(props.x, width - menuWidth - 4))
  const top = Math.max(4, Math.min(props.y, height - maxHeight))
  return { left: `${left}px`, top: `${top}px`, maxHeight: `${maxHeight}px`, width: `${menuWidth}px` }
})

function toggleGroup(group: string): void {
  expandedGroup.value = expandedGroup.value === group ? null : group
}

function select(type: PetIntentType): void {
  emit('select', type)
  emit('close')
}

function chooseAction(animationId: string): void {
  emit('action', animationId)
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
  min-width: 118px;
  max-height: 360px;
  overflow-y: auto;
  padding: 5px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  font-size: 13px;
  font-family: 'YouYuan', '幼圆', 'Microsoft YaHei', 'PingFang SC', sans-serif;
  z-index: 10;
}

.menu-item {
  padding: 5px 9px;
  border: none;
  border-radius: 7px;
  background: transparent;
  text-align: left;
  cursor: pointer;
  font: inherit;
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

.menu-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.menu-arrow {
  font-size: 11px;
  color: #6b7280;
}

.menu-actions {
  display: flex;
  flex-direction: column;
}

.menu-group-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-left: 14px;
}

.menu-group-name {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.menu-group-count {
  flex: none;
  font-size: 11px;
  color: #9ca3af;
}

.menu-sub-item {
  padding-left: 18px;
}

.menu-sep {
  height: 1px;
  margin: 3px 0;
  background: #e5e7eb;
}
</style>
