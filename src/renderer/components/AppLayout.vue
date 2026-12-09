<template>
  <div class="app-shell">
    <aside class="sidebar">
      <a class="brand" href="#/today" aria-label="周报便签首页">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>
          <span class="brand-name">周报便签</span>
          <span class="brand-sub">Weekly notes</span>
        </span>
      </a>
      <nav class="primary-nav" aria-label="主导航">
        <RouterLink class="nav-link" to="/today"><AppIcon name="square-check-big" /><span>今日</span></RouterLink>
        <RouterLink class="nav-link" to="/todos"><AppIcon name="list-todo" /><span>全部待办</span></RouterLink>
        <RouterLink class="nav-link" to="/summary"><AppIcon name="calendar-days" /><span>周汇总</span></RouterLink>
        <RouterLink class="nav-link" to="/history"><AppIcon name="archive" /><span>历史周</span></RouterLink>
        <RouterLink class="nav-link" to="/settings"><AppIcon name="settings" /><span>设置</span></RouterLink>
      </nav>
      <div class="sidebar-foot">
        <span class="local-status"><span class="status-dot"></span>本地工作空间</span>
        <p>数据只留在此设备<br />工作日 11:30 / 16:30 提醒</p>
        <span class="reminder-hint"><AppIcon name="bell" size="sm" />托盘可打开提醒小窗</span>
      </div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div>
          <p class="eyebrow">个人工作空间</p>
          <h1>{{ title }}</h1>
        </div>
      </header>
      <main class="page-main">
        <slot />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'

const route = useRoute()
const title = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : '周报便签'))
</script>
