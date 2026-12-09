<template>
  <AppLayout>
    <RouterView />
  </AppLayout>
  <ToastHost />
  <IconSprite />
</template>

<script setup lang="ts">
import AppLayout from './components/AppLayout.vue'
import IconSprite from './components/IconSprite.vue'
import ToastHost from './components/ToastHost.vue'
</script>
