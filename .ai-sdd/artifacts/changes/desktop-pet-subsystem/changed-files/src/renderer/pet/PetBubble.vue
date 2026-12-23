<template>
  <div v-if="bubble" class="pet-bubble" :class="`is-${bubble.type}`" role="status">
    {{ bubble.text }}
  </div>
</template>

<script setup lang="ts">
import type { PetBubbleView } from '../../shared/types'

defineProps<{ bubble: PetBubbleView | null }>()
</script>

<style scoped>
.pet-bubble {
  position: fixed;
  left: 50%;
  bottom: 100%;
  transform: translateX(-50%);
  min-width: 120px;
  max-width: 240px;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.96);
  color: #1f2937;
  font-size: 12px;
  line-height: 1.4;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  pointer-events: none;
  white-space: normal;
}

.pet-bubble.is-reminder {
  background: #fff4e5;
  border: 1px solid #f0a640;
  color: #8a4b00;
  font-weight: 600;
}
</style>
