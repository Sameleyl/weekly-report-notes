<template>
  <section class="state-panel" :class="{ 'is-error': tone === 'error' }">
    <div class="state-icon">
      <AppIcon :name="icon" />
    </div>
    <h2>{{ title }}</h2>
    <p v-if="description">{{ description }}</p>
    <slot />
  </section>
</template>

<script setup lang="ts">
import AppIcon from './AppIcon.vue'

withDefaults(defineProps<{ title: string; description?: string; icon?: string; tone?: 'default' | 'error' }>(), {
  description: undefined,
  icon: 'inbox',
  tone: 'default'
})
</script>
