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
/* 对齐 dsh-pet 原生气泡：白色半透明圆泡 + 底部小尾巴 + 圆体字。 */
.pet-bubble {
  position: absolute;
  left: 50%;
  top: 4px;
  transform: translateX(-50%);
  z-index: 4;
  width: max-content;
  min-width: 120px;
  max-width: 320px;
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
  pointer-events: none;
  white-space: normal;
  overflow-wrap: break-word;
}

.pet-bubble::after {
  content: '';
  position: absolute;
  left: var(--pet-tail-left, 50%);
  bottom: -7px;
  transform: translateX(-50%);
  border: 8px solid transparent;
  border-top-color: rgba(255, 255, 255, 0.92);
  border-bottom: none;
}

.pet-bubble.is-reminder {
  background: rgba(255, 247, 234, 0.96);
  font-weight: 600;
}

.pet-bubble.is-reminder::after {
  border-top-color: rgba(255, 247, 234, 0.96);
}
</style>
