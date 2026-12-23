<template>
  <div class="pet-app">
    <PetStage :view="view" :instance-id="instanceId" @menu="openMenu" />
    <PetBubble :bubble="view?.bubble ?? null" />
    <PetChecklist
      v-if="view?.checklist"
      :checklist="view.checklist"
      @toggle="toggleTodo"
      @dismiss="dismissChecklist"
    />
    <PetContextMenu
      v-if="menu"
      :x="menu.x"
      :y="menu.y"
      :can-add-pet="view?.canAddPet ?? false"
      @select="onMenuSelect"
      @close="menu = null"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { PetInstanceViewDTO, PetIntentType, PetStateChangedPayload } from '../../shared/types'
import { api, subscribe } from '../api/desktop'
import PetBubble from './PetBubble.vue'
import PetChecklist from './PetChecklist.vue'
import PetContextMenu from './PetContextMenu.vue'
import PetStage from './PetStage.vue'

const instanceId = new URLSearchParams(window.location.search).get('instanceId') ?? 'pet-1'
const view = ref<PetInstanceViewDTO | null>(null)
const menu = ref<{ x: number; y: number } | null>(null)
let off: (() => void) | undefined

function openMenu(position: { x: number; y: number }): void {
  menu.value = position
}

async function sendIntent(type: PetIntentType, todoId?: string): Promise<void> {
  try {
    await api.petIntent({ instanceId, type, ...(todoId ? { todoId } : {}) })
  } catch {
    // 意图失败不崩溃，界面保持当前状态
  }
}

function toggleTodo(todoId: string): void {
  void sendIntent('toggle-todo', todoId)
}

function dismissChecklist(): void {
  void sendIntent('dismiss-checklist')
}

function onMenuSelect(type: PetIntentType): void {
  void sendIntent(type)
}

onMounted(() => {
  void api
    .getPetSnapshot(instanceId)
    .then((snapshot) => {
      view.value = snapshot
    })
    .catch(() => undefined)
  off = subscribe('pet:state-changed', (payload) => {
    const data = payload as PetStateChangedPayload | undefined
    if (!data || data.instanceId !== instanceId) return
    view.value = data.state
  })
})

onUnmounted(() => {
  off?.()
})
</script>

<style scoped>
.pet-app {
  position: relative;
  width: 100vw;
  height: 100vh;
  background: transparent;
  overflow: visible;
}
</style>
