import { createRouter, createWebHashHistory } from 'vue-router'
import TodayPage from './pages/TodayPage.vue'
import TodosPage from './pages/TodosPage.vue'
import SummaryPage from './pages/SummaryPage.vue'
import HistoryPage from './pages/HistoryPage.vue'
import SettingsPage from './pages/SettingsPage.vue'
import ReminderWindow from './pages/ReminderWindow.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/today' },
    { path: '/today', name: 'today', component: TodayPage, meta: { title: '今日待办' } },
    { path: '/todos', name: 'todos', component: TodosPage, meta: { title: '全部待办' } },
    { path: '/summary', name: 'summary', component: SummaryPage, meta: { title: '周汇总' } },
    { path: '/history', name: 'history', component: HistoryPage, meta: { title: '历史周' } },
    { path: '/settings', name: 'settings', component: SettingsPage, meta: { title: '设置' } },
    {
      path: '/reminder',
      name: 'reminder',
      component: ReminderWindow,
      meta: { title: '待办提醒', standalone: true }
    },
    { path: '/:pathMatch(.*)*', redirect: '/today' }
  ]
})

export default router
