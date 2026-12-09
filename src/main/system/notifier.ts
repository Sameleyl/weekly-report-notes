import { app, Notification } from 'electron'
import type { ReminderPayloadDTO } from '../../shared/types'
import { logger } from '../utils/logger'

export interface Notifier {
  show: (payload: ReminderPayloadDTO) => void
}

/** 系统通知；通知不可用或异常时直接打开提醒小窗兜底。 */
export function createNotifier(openReminder: (date: string) => void): Notifier {
  app.setAppUserModelId('com.weeklyreport.notes')
  return {
    show(payload: ReminderPayloadDTO): void {
      const body = `今日新增 ${payload.todayNew.length} 条，历史未完成 ${payload.openItems.length} 条`
      try {
        if (!Notification.isSupported()) {
          logger.warn('notification unsupported, open reminder window')
          openReminder(payload.date)
          return
        }
        const notification = new Notification({ title: '待办提醒', body })
        notification.on('click', () => openReminder(payload.date))
        notification.show()
      } catch (error) {
        logger.warn('notification show failed, open reminder window', {
          message: error instanceof Error ? error.message : String(error)
        })
        openReminder(payload.date)
      }
    }
  }
}
