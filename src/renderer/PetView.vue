<template>
  <div
    class="pet"
    role="button"
    tabindex="0"
    aria-label="待办浮标，点击展开"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown.enter="expand"
    @keydown.space.prevent="expand"
  >
    <span class="pet-label">todo</span>
    <span class="pet-dot" :class="{ 'is-active': hasOpen }" aria-hidden="true"></span>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { PET_FORM_SIZE } from '../shared/types'
import { api, reportError, subscribe } from './api/desktop'
import { createPetPointerTracker, hasOpenTodos } from '../shared/petView'

const hasOpen = ref(false)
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
  dragging = true
  ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
  tracker.down(event)
}

function onPointerMove(event: PointerEvent): void {
  if (!dragging) return
  tracker.move(event)
}

function onPointerUp(event: PointerEvent): void {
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
    hasOpen.value = hasOpenTodos(await api.listTodos({ filter: 'open' }))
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
