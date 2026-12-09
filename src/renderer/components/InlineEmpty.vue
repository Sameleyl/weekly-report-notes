<template>
  <div class="inline-empty">
    <strong>{{ title }}</strong>
    <span>{{ description }}</span>
    <div v-if="$slots.default" style="margin-top: 16px">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>
