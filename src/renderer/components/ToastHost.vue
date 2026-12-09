<template>
  <div class="toast-host">
    <div v-for="item in toasts" :key="item.id" class="toast" :class="item.kind" role="status">
      <AppIcon :name="iconFor(item.kind)" size="sm" />
      <span>{{ item.message }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { toasts, type ToastKind } from '../api/toast'
import AppIcon from './AppIcon.vue'

function iconFor(kind: ToastKind): string {
  if (kind === 'error') return 'triangle-alert'
  if (kind === 'success') return 'check-circle-2'
  return 'bell'
}
</script>
