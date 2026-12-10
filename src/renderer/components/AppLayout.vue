<template>
  <div class="window-root">
    <div class="window-titlebar" @dblclick="toggleMaximize">
      <span class="window-title">周报便签</span>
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
          <p>数据只留在此设备<br />周五 16:30 自动收口</p>
          <button type="button" class="reminder-link" @click="openReminder">
            <AppIcon name="bell" size="sm" />提醒小窗
          </button>
          <button type="button" class="widget-link" @click="showWidget">
            <AppIcon name="square-check-big" size="sm" />桌面组件
          </button>
        </div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <div>
            <p class="eyebrow">个人工作空间</p>
            <h1>{{ title }}</h1>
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

async function openReminder(): Promise<void> {
  try {
    await api.openReminder()
  } catch (error) {
    reportError(error)
  }
}

async function showWidget(): Promise<void> {
  try {
    await api.setWidgetState({ visible: true })
  } catch (error) {
    reportError(error)
  }
}
</script>
