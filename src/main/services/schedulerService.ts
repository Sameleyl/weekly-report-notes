import { powerMonitor } from 'electron'
import { addDays, formatLocalDate, todayLocal, weekStartOf } from '../../shared/dateWeek'
import type { ReminderPayloadDTO } from '../../shared/types'
import type { SettingRepository } from '../repositories/settingRepository'
import type { HolidayService } from './holidayService'
import type { ReminderPayloadService } from './reminderPayloadService'
import type { SummaryService } from './summaryService'
import { planTick, type ReminderSlot } from './schedulerLogic'

export interface SchedulerDeps {
  settings: SettingRepository
  holidays: HolidayService
  payloads: ReminderPayloadService
  summaries: SummaryService
  notify: (payload: ReminderPayloadDTO) => void
  onError: (error: unknown, phase: string) => void
}

export class SchedulerService {
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly deps: SchedulerDeps) {}

  start(): void {
    this.deps.settings.deleteFiredBefore(addDays(todayLocal(), -60))
    this.timer = setInterval(() => this.tick(), 20_000)
    powerMonitor.on('resume', this.handleResume)
    powerMonitor.on('unlock-screen', this.handleResume)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    powerMonitor.removeListener('resume', this.handleResume)
    powerMonitor.removeListener('unlock-screen', this.handleResume)
  }

  /** 休眠恢复/解锁：只做一次当前分钟判定，不补发已错过时点。 */
  private handleResume = (): void => {
    this.tick()
  }

  tick(now: Date = new Date()): void {
    try {
      const slots: ReminderSlot[] = this.deps.settings.listReminderSettings().map((row) => ({
        id: row.id,
        kind: row.kind,
        fireTime: row.fire_time,
        weekdayScope: row.weekday_scope,
        enabled: row.enabled === 1
      }))
      const remindersEnabled = (this.deps.settings.get('reminders_enabled') ?? '1') === '1'
      const plan = planTick({
        now,
        slots,
        isNonWorkday: this.deps.holidays.isNonWorkday(formatLocalDate(now)),
        remindersEnabled,
        hasFired: (key) => this.deps.settings.get(key) !== null
      })
      if (!plan.fireReminder && !plan.fireSummary) return

      if (plan.fireReminder) {
        this.deps.settings.set(plan.reminderKey, '1')
        try {
          this.deps.notify(this.deps.payloads.build(plan.date))
        } catch (error) {
          this.deps.onError(error, 'scheduler.notify')
        }
      }

      if (plan.fireSummary) {
        this.deps.settings.set(plan.summaryKey, '1')
        try {
          this.deps.summaries.generate(weekStartOf(plan.date), 'auto')
        } catch (error) {
          this.deps.onError(error, 'scheduler.summary')
        }
      }
    } catch (error) {
      this.deps.onError(error, 'scheduler.tick')
    }
  }
}
