<template>
  <div
    class="pet"
    role="button"
    tabindex="0"
    aria-label="待办桌面宠物，单击展开，拖动可移动"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @pointerenter="hovered = true"
    @pointerleave="hovered = false"
    @keydown.enter="expand"
    @keydown.space.prevent="expand"
  >
    <PetMascot :has-open="hasOpen" :hovered="hovered" :pressed="pressing" :count="openCount" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { PET_FORM_SIZE } from '../shared/types'
import { api, reportError, subscribe } from './api/desktop'
import { createPetPointerTracker } from '../shared/petView'
import PetMascot from './components/PetMascot.vue'

const openCount = ref(0)
const hasOpen = computed(() => openCount.value > 0)
const hovered = ref(false)
const pressing = ref(false)
let off: (() => void) | undefined
let dragging = false
let lastSentAt = 0

const tracker = createPetPointerTracker({
  petSize: PET_FORM_SIZE,
  move: (position) => {
    // 拖拽期间节流写库，抬起时再补最终位置（R4）。
    const now = Date.now()
    if (now - lastSentAt < 16) return
    lastSentAt = now
    void api.setWidgetState(position).catch(reportError)
  },
  click: () => {
    void expand()
  }
})

async function expand(): Promise<void> {
  try {
    await api.setForm('card')
  } catch (error) {
    reportError(error)
  }
}

function onPointerDown(event: PointerEvent): void {
  pressing.value = true
  dragging = true
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  tracker.down(event)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  tracker.move(event)
}

function onPointerUp(event: PointerEvent): void {
  pressing.value = false
  if (!dragging) return
  dragging = false
  ;(event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId)
  const dragged = tracker.up()
  if (dragged) {
    const finalPosition = tracker.lastPosition()
    if (finalPosition) void api.setWidgetState(finalPosition).catch(reportError)
  }
}

async function reload(): Promise<void> {
  try {
    const items = await api.listTodos({ filter: 'open' })
    openCount.value = items.length
  } catch (error) {
    reportError(error)
  }
}

onMounted(() => {
  void reload()
  off = subscribe('todo:changed', () => {
    void reload()
  })
})

onUnmounted(() => {
  off?.()
})
</script>
