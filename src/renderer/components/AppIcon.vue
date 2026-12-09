<template>
  <svg class="icon" :class="{ 'icon-sm': size === 'sm' }" aria-hidden="true">
    <use :href="`#i-${name}`" />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ name: string; size?: 'sm' }>()
</script>
