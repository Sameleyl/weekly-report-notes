<template>
  <div class="widget-root-host">
    <PetView v-show="form === 'pet'" />
    <WidgetApp v-show="form === 'card'" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { WidgetForm, WidgetFormChangedPayload } from '../shared/types'
import { api, subscribe } from './api/desktop'
import PetView from './PetView.vue'
import WidgetApp from './WidgetApp.vue'

// 以主进程 form 为单一真源；两视图常驻、用 v-show 保留实例（切换不重置，C-5/R2）。
const form = ref<WidgetForm>('pet')
let off: (() => void) | undefined

onMounted(() => {
  void api
    .getWidgetState()
    .then((state) => {
      form.value = state.form
    })
    .catch(() => undefined)
  off = subscribe('widget:form-changed', (payload) => {
    const form_ = (payload as WidgetFormChangedPayload | undefined)?.form
    if (form_) form.value = form_
  })
})

onUnmounted(() => {
  off?.()
})
</script>
