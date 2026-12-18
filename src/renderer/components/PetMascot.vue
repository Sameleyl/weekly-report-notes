<!--
  自绘原创桌面宠物形象“便签小精灵”：白色便签身体 + 黑色手写风表情 + 胸前 todo + 右下状态点。
  未使用奶龙、DeepSeek 二创等任何第三方角色/素材；纯内联 SVG 与 scoped CSS，无外部图片/字体/网络请求。
  来源与许可说明见 resources/ASSETS-LICENSE.md（随项目 UNLICENSED 自有资产，可随应用分发）。
-->
<template>
  <span
    class="pet-mascot"
    :class="[`is-${visual.variant}`, { 'is-hovered': hovered, 'is-pressed': pressed }]"
  >
    <svg
      class="pet-mascot-svg"
      viewBox="0 0 56 56"
      role="img"
      :aria-label="visual.statusText"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{{ visual.statusText }}</title>
      <ellipse class="mascot-shadow" cx="28" cy="50" rx="14" ry="2.4" />

      <path class="mascot-arm mascot-arm-left" d="M11 26 Q5 25 5 20" />
      <g class="mascot-arm-right">
        <path class="mascot-arm" d="M45 26 Q51 25 51 20" />
      </g>

      <path class="mascot-body" d="M14 7 H42 Q48 7 48 13 V35 L40 43 H14 Q8 43 8 37 V13 Q8 7 14 7 Z" />
      <path class="mascot-fold" d="M40 43 V37 Q40 35 42 35 H48 Z" />

      <g v-if="hasOpen" class="mascot-eyes mascot-eyes-open">
        <circle class="mascot-eye" cx="19" cy="20" r="2.4" />
        <circle class="mascot-eye" cx="37" cy="20" r="2.4" />
        <circle class="mascot-eye-highlight" cx="18.2" cy="19.2" r="0.8" />
        <circle class="mascot-eye-highlight" cx="36.2" cy="19.2" r="0.8" />
      </g>
      <g v-else class="mascot-eyes mascot-eyes-idle">
        <path class="mascot-eye-line" d="M16.5 20.5 Q19 18 21.5 20.5" />
        <path class="mascot-eye-line" d="M34.5 20.5 Q37 18 39.5 20.5" />
      </g>

      <path v-if="hasOpen" class="mascot-mouth" d="M24 25 Q28 29 32 25" />
      <path v-else class="mascot-mouth" d="M25 26 Q28 27.5 31 26" />

      <g class="mascot-todo" aria-hidden="true">
        <path d="M18 32.5 h3.4 M19.7 31 v6" />
        <circle cx="24.6" cy="34.6" r="1.7" />
        <circle cx="29.9" cy="34.6" r="1.7" />
        <path d="M31.65 30.5 v6.6" />
        <circle cx="35.5" cy="34.6" r="1.7" />
      </g>

      <circle class="mascot-status-ring" cx="46" cy="45" r="4.5" />
      <circle class="mascot-status-dot" cx="46" cy="45" r="4.5" />
    </svg>

    <span
      v-if="hasOpen && typeof count === 'number' && count > 0"
      class="pet-mascot-badge"
      aria-hidden="true"
    >
      {{ count > 99 ? '99+' : count }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { resolvePetVisual } from '../../shared/petView'

const props = defineProps<{
  hasOpen: boolean
  hovered: boolean
  pressed: boolean
  count?: number
}>()

const visual = computed(() => resolvePetVisual(props.hasOpen))
</script>

<style scoped>
.pet-mascot {
  position: relative;
  display: block;
  width: 56px;
  height: 56px;
  user-select: none;
  transition: transform 180ms ease;
}
.pet-mascot-svg {
  display: block;
  width: 100%;
  height: 100%;
}
.mascot-shadow {
  fill: var(--fill-strong);
  opacity: 0.55;
}
.mascot-body {
  fill: var(--card);
  stroke: var(--label);
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.mascot-fold {
  fill: var(--fill);
  stroke: var(--label);
  stroke-width: 1.4;
  stroke-linejoin: round;
}
.mascot-arm {
  fill: none;
  stroke: var(--label);
  stroke-width: 1.8;
  stroke-linecap: round;
}
.mascot-eye {
  fill: var(--label);
}
.mascot-eye-highlight {
  fill: var(--card);
}
.mascot-eye-line,
.mascot-mouth {
  fill: none;
  stroke: var(--label);
  stroke-width: 1.5;
  stroke-linecap: round;
}
.mascot-todo path,
.mascot-todo circle {
  fill: none;
  stroke: var(--label);
  stroke-width: 1.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.mascot-status-dot {
  fill: var(--tertiary);
  opacity: 0.6;
  stroke: var(--card);
  stroke-width: 1.4;
  transition: fill 180ms ease, opacity 180ms ease;
}
.mascot-status-ring {
  fill: none;
  stroke: var(--blue);
  stroke-width: 1.2;
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
}
.pet-mascot.is-active .mascot-status-dot {
  fill: var(--blue);
  opacity: 1;
}
.pet-mascot.is-active .mascot-status-ring {
  animation: pet-ring 2.4s ease-out infinite;
}
.pet-mascot.is-hovered {
  transform: translateY(-2px);
}
.pet-mascot.is-hovered .mascot-arm-right {
  transform-box: fill-box;
  transform-origin: 0% 50%;
  animation: pet-wave 0.5s ease-in-out infinite alternate;
}
.pet-mascot.is-active.is-hovered .mascot-eyes-open {
  transform-box: fill-box;
  transform-origin: center;
  animation: pet-blink 0.9s ease-in-out infinite;
}
.pet-mascot.is-pressed {
  transform: translateY(0) scale(0.94);
}
.pet-mascot-badge {
  position: absolute;
  top: 1px;
  right: 1px;
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  color: var(--card);
  background: var(--blue);
  border-radius: 999px;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
@keyframes pet-wave {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(18deg);
  }
}
@keyframes pet-blink {
  0%,
  60%,
  100% {
    transform: scaleY(1);
  }
  75% {
    transform: scaleY(0.15);
  }
}
@keyframes pet-ring {
  0% {
    transform: scale(0.8);
    opacity: 0.5;
  }
  70%,
  100% {
    transform: scale(1.7);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pet-mascot,
  .pet-mascot * {
    animation: none !important;
    transition: none !important;
  }
  .pet-mascot.is-hovered {
    transform: none;
  }
}
</style>
