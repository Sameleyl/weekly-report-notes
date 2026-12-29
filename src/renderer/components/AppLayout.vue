<template>
  <div class="window-root">
    <div class="window-titlebar" @dblclick="toggleMaximize">
      <span class="window-title"><img class="window-app-icon" :src="smallBrandIcon" alt="" width="16" height="16" />周报便签</span>
      <div class="window-controls" @dblclick.stop>
        <button type="button" aria-label="最小化" title="最小化" @click.stop="minimize">
          <AppIcon name="minus" size="sm" />
        </button>
        <button type="button" aria-label="最大化/还原" title="最大化/还原" @click.stop="toggleMaximize">
          <AppIcon name="square" size="sm" />
        </button>
        <button type="button" class="close" aria-label="关闭" title="关闭" @click.stop="closeWindow">
          <AppIcon name="x" size="sm" />
        </button>
      </div>
    </div>

    <div class="app-shell">
      <aside class="sidebar">
        <a class="brand" href="#/today" aria-label="周报便签首页">
          <img class="brand-app-icon" :src="brandIcon" alt="" width="35" height="35" />
          <span>
            <span class="brand-name">周报便签</span>
            <span class="brand-sub">Weekly notes</span>
          </span>
        </a>
        <nav class="primary-nav" aria-label="主导航">
          <span class="nav-section-label">工作空间</span>
          <RouterLink class="nav-link" to="/today"><AppIcon name="square-check-big" /><span>今日</span></RouterLink>
          <RouterLink class="nav-link" to="/todos"><AppIcon name="list-todo" /><span>全部待办</span></RouterLink>
          <RouterLink class="nav-link" to="/daily"><AppIcon name="pencil" /><span>每日日报</span></RouterLink>
          <RouterLink class="nav-link" to="/summary"><AppIcon name="calendar-days" /><span>周汇总</span></RouterLink>
          <RouterLink class="nav-link" to="/history"><AppIcon name="archive" /><span>历史周</span></RouterLink>
          <span class="nav-section-label nav-section-secondary">应用</span>
          <RouterLink class="nav-link" to="/settings"><AppIcon name="settings" /><span>设置</span></RouterLink>
          <RouterLink class="nav-link" to="/about"><AppIcon name="info" /><span>关于</span></RouterLink>
        </nav>
        <div class="sidebar-foot">
          <span class="local-status"><span class="status-dot"></span>本地工作空间</span>
          <p>数据仅保存在此设备</p>
        </div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <div class="breadcrumbs" aria-label="当前位置">
            <span>工作空间</span><span class="breadcrumb-separator" aria-hidden="true">›</span>
            <span class="current-page">{{ title }}</span>
          </div>
          <div class="top-actions">
            <span class="top-badge"><span class="status-dot"></span>本地 · 离线</span>
          </div>
        </header>
        <main class="page-main">
          <slot />
        </main>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { api, reportError } from '../api/desktop'
import AppIcon from './AppIcon.vue'
import brandIcon from '../../../resources/icon.svg'
import smallBrandIcon from '../../../resources/icon-small.svg'

const route = useRoute()
const title = computed(() => (typeof route.meta.title === 'string' ? route.meta.title : '周报便签'))

async function minimize(): Promise<void> {
  try {
    await api.minimizeWindow()
  } catch (error) {
    reportError(error)
  }
}

async function toggleMaximize(): Promise<void> {
  try {
    await api.toggleMaximize()
  } catch (error) {
    reportError(error)
  }
}

async function closeWindow(): Promise<void> {
  try {
    await api.closeWindow()
  } catch (error) {
    reportError(error)
  }
}
</script>

<style scoped>
.window-app-icon, .brand-app-icon { flex-shrink: 0; display: block; }
</style>
