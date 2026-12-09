import { app, Notification } from 'electron'
import type { ReminderPayloadDTO } from '../../shared/types'
import { logger } from '../utils/logger'

export interface Notifier {
  show: (payload: ReminderPayloadDTO) => void
}

/** Windows 系统通知；点击打开主窗口。通知不可用或异常时直接打开主窗口兜底。 */
export function createNotifier(openMain: () => void): Notifier {
  app.setAppUserModelId('com.weeklyreport.notes')
  return {
    show(payload: ReminderPayloadDTO): void {
      const doneToday = payload.todayNew.filter((item) => item.status === 'done').length
      const body = `今日新增 ${payload.todayNew.length} 条 · 已完成 ${doneToday} 条`
      try {
        if (!Notification.isSupported()) {
          logger.warn('notification unsupported, open main window')
          openMain()
          return
        }
        const notification = new Notification({ title: '周报便签', body })
        notification.on('click', () => openMain())
        notification.show()
      } catch (error) {
        logger.warn('notification show failed, open main window', {
          message: error instanceof Error ? error.message : String(error)
        })
        openMain()
      }
    }
  }
}
