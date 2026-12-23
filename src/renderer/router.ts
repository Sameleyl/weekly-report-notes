import { createRouter, createWebHashHistory } from 'vue-router'
import TodayPage from './pages/TodayPage.vue'
import TodosPage from './pages/TodosPage.vue'
import DailyReportPage from './pages/DailyReportPage.vue'
import SummaryPage from './pages/SummaryPage.vue'
import HistoryPage from './pages/HistoryPage.vue'
import SettingsPage from './pages/SettingsPage.vue'
import AboutPage from './pages/AboutPage.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/today' },
    { path: '/today', name: 'today', component: TodayPage, meta: { title: '今日待办' } },
    { path: '/todos', name: 'todos', component: TodosPage, meta: { title: '全部待办' } },
    { path: '/daily', name: 'daily', component: DailyReportPage, meta: { title: '每日日报' } },
    { path: '/summary', name: 'summary', component: SummaryPage, meta: { title: '周汇总' } },
    { path: '/history', name: 'history', component: HistoryPage, meta: { title: '历史周' } },
    { path: '/settings', name: 'settings', component: SettingsPage, meta: { title: '设置' } },
    { path: '/about', name: 'about', component: AboutPage, meta: { title: '关于' } },
    { path: '/:pathMatch(.*)*', redirect: '/today' }
  ]
})

export default router
