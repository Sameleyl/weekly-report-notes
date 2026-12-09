<template>
  <AppLayout v-if="!standalone">
    <RouterView />
  </AppLayout>
  <RouterView v-else />
  <ToastHost />
  <IconSprite />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppLayout from './components/AppLayout.vue'
import IconSprite from './components/IconSprite.vue'
import ToastHost from './components/ToastHost.vue'

const route = useRoute()
const standalone = computed(() => route.meta.standalone === true)
</script>
