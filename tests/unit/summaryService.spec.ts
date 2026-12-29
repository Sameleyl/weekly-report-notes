import Database from 'better-sqlite3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppError } from '../../src/shared/errors'
import type { DailyReportDTO } from '../../src/shared/types'
import { migrate } from '../../src/main/db/migrate'
import { DailyReportRepository } from '../../src/main/repositories/dailyReportRepository'
import { SummaryRepository } from '../../src/main/repositories/summaryRepository'
import { TodoRepository } from '../../src/main/repositories/todoRepository'
import { DailyReportService } from '../../src/main/services/dailyReportService'
import { SummaryCopyService } from '../../src/main/services/summaryCopyService'
import { TodoService } from '../../src/main/services/todoService'
import { SummaryService } from '../../src/main/services/summaryService'
import { planTick } from '../../src/main/services/schedulerLogic'
import bundledHolidays from '../../resources/holidays/holidays.json'

const NOW = new Date(2024, 0, 10, 10, 0).getTime() // 周三，本周一 2024-01-08

class MockDailyReportRepository {
  reports = new Map<string, DailyReportDTO>()

  listRange(startDate: string, endDate: string): DailyReportDTO[] {
    return [...this.reports.values()]
      .filter((report) => report.date >= startDate && report.date <= endDate)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  }

  listAll(): DailyReportDTO[] {
    return [...this.reports.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
  }
}

function report(date: string, content: string, updatedAt = 1): DailyReportDTO {
  return { date, content, createdAt: 1, updatedAt }
}

function getError(fn: () => unknown): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error('预期抛出异常，但未抛出')
}

function setup(initialReports: DailyReportDTO[] = []) {
  const repo = new MockDailyReportRepository()
  for (const item of initialReports) repo.reports.set(item.date, item)
  const broadcast = vi.fn()
  const emptyTodos = { listCompletedBetween: () => [], listAll: () => [] }
  const service = new SummaryService(repo as unknown as DailyReportRepository, emptyTodos, broadcast, () => NOW)
  return { service, repo, broadcast }
}

describe('SummaryService（基于每日日报）', () => {
  it('weekStart 必须为周一且不晚于本周一', () => {
    const { service } = setup()
    expect(getError(() => service.generate('2024-01-09', 'manual')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.generate('2024-01-15', 'manual')).code).toBe('ERR_VALIDATION_001')
    expect(getError(() => service.get('2024-13-01')).code).toBe('ERR_VALIDATION_001')
  })

  it('按周一至周五聚合日报，周末与跨周日报不计入', () => {
    const { service } = setup([
      report('2024-01-01', '周一日报', 10),
      report('2024-01-03', '周三日报', 30),
      report('2024-01-06', '周六日报', 60),
      report('2024-01-08', '下周一日报', 80)
    ])
    const summary = service.get('2024-01-01')
    expect(summary.days.map((day) => day.date)).toEqual([
      '2024-01-01',
      '2024-01-02',
      '2024-01-03',
      '2024-01-04',
      '2024-01-05'
    ])
    expect(summary.days.map((day) => day.content)).toEqual(['周一日报', null, '周三日报', null, null])
    expect(summary.reportCount).toBe(2)
    expect(summary.updatedAt).toBe(30)
  })

  it('空周返回全空日报与 0 计数', () => {
    const { service } = setup()
    const summary = service.get('2024-01-01')
    expect(summary.reportCount).toBe(0)
    expect(summary.days.every((day) => day.content === null)).toBe(true)
    expect(summary.updatedAt).toBe(0)
  })

  it('元旦周五跳过定时刷新，已保存的跨年周日报仍在历史汇总中', () => {
    const holidayDates = new Set(bundledHolidays.years.flatMap((year) => year.days.map((day) => day.date)))
    const slot = { id: 'summary_fri_1630', kind: 'summary' as const, fireTimes: ['16:30'],
      weekdays: [5], startTime: '00:00', endTime: '23:59', enabled: true }
    const tick = (now: Date, date: string) => planTick({
      now, slots: [slot], isHoliday: holidayDates.has(date), remindersEnabled: true, hasFired: () => false
    })
    expect(holidayDates.has('2027-01-01')).toBe(true)
    expect(tick(new Date(2027, 0, 1, 16, 30), '2027-01-01').fireSummary).toBe(false)
    expect(tick(new Date(2027, 0, 8, 16, 30), '2027-01-08').fireSummary).toBe(true)

    const { service, broadcast } = setup([report('2026-12-31', '合成跨年测试日报', 10)])
    expect(service.list()[0]).toMatchObject({ weekStart: '2026-12-28', reportCount: 1 })
    expect(service.get('2026-12-28').days.find((day) => day.date === '2026-12-31')?.content)
      .toBe('合成跨年测试日报')
    expect(broadcast).not.toHaveBeenCalled()
  })

  it('generate 广播刷新事件；list 按周分组倒序并统计日报数', () => {
    const { service, broadcast } = setup([
      report('2024-01-01', 'A', 1),
      report('2024-01-03', 'B', 3),
      report('2024-01-08', 'C', 8)
    ])
    service.generate('2024-01-01', 'manual')
    expect(broadcast).toHaveBeenCalledWith('summary:changed', { weekStart: '2024-01-01' })

    const list = service.list()
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ weekStart: '2024-01-08', reportCount: 1, updatedAt: 8 })
    expect(list[1]).toMatchObject({ weekStart: '2024-01-01', reportCount: 2, updatedAt: 3 })
  })
})


describe('自动日报（真实 SQLite 仓库）', () => {
  const dbs: InstanceType<typeof Database>[] = []
  afterEach(() => dbs.splice(0).forEach((db) => db.close()))

  const localTime = (date: number, hour = 0, min = 0, sec = 0, ms = 0) =>
    new Date(2024, 0, date, hour, min, sec, ms).getTime()

  function setupDatabase() {
    const db = new Database(':memory:')
    dbs.push(db)
    migrate(db)
    const reports = new DailyReportRepository(db)
    const todos = new TodoRepository(db)
    const broadcast = vi.fn()
    let now = localTime(1)
    const setTime = (value: number) => { now = value }
    const clock = () => now
    const daily = new DailyReportService(reports, broadcast, clock)
    const summary = new SummaryService(reports, todos, broadcast, clock)
    const todo = new TodoService(todos, new SummaryRepository(db), broadcast, clock)
    const writeText = vi.fn()
    const copy = new SummaryCopyService(summary, writeText)
    const complete = (content: string, todoDate: string, completedAt: number) => {
      setTime(completedAt)
      const item = todo.create({ content, todoDate })
      return todo.setStatus({ id: item.id, completed: true })
    }
    return { daily, reports, summary, todo, setTime, complete, copy, writeText, broadcast }
  }

  it('用本机实际完成日期分组，包含迟完成的待办，排除未完成、周末与别周', () => {
    const { summary, todo, complete, reports, copy, writeText } = setupDatabase()
    complete('前周周日完成', '2023-12-29', localTime(0, 23, 59, 59, 999))
    complete('原定周日，周一零点完成', '2023-12-31', localTime(1))
    complete('周一另一项', '2024-01-07', localTime(1, 8))
    todo.create({ content: '本周没完成', todoDate: '2024-01-01' })
    complete('周五末刻完成', '2023-12-01', localTime(5, 23, 59, 59, 999))
    complete('周六零点完成', '2024-01-05', localTime(6))
    complete('下周一零点完成', '2024-01-05', localTime(8))

    const week = summary.get('2024-01-01')
    expect(week.days.map(({ source }) => source)).toEqual(['auto', null, null, null, 'auto'])
    expect(week.days[0].content).toBe('已完成：\n1. 原定周日，周一零点完成\n2. 周一另一项')
    expect(week.days[4].content).toBe('已完成：\n1. 周五末刻完成')
    expect(summary.get('2024-01-08').days[0].content).toBe('已完成：\n1. 下周一零点完成')
    expect(summary.list().map(({ weekStart, reportCount }) => ({ weekStart, reportCount }))).toEqual([
      { weekStart: '2024-01-08', reportCount: 1 },
      { weekStart: '2024-01-01', reportCount: 2 }
    ])
    expect(copy.copy('2024-01-01', '2024-01-01').text).toBe(week.days[0].content)
    expect(copy.copy('2024-01-01').text).toBe(`【01/01 周一】\n${week.days[0].content}\n\n【01/05 周五】\n${week.days[4].content}`)
    expect(writeText).toHaveBeenCalledTimes(2)
    expect(reports.listAll()).toEqual([])
  })

  it('保存手写日报立即覆盖自动内容，不被后续待办覆盖，清空后自动恢复', () => {
    const { summary, daily, reports, complete, copy, setTime } = setupDatabase()
    const monday = '2024-01-01'
    complete('自动事项', monday, localTime(1, 8))
    setTime(localTime(1, 9))
    expect(summary.get(monday).days[0].source).toBe('auto')
    expect(daily.get(monday)).toBeNull()
    daily.save({ date: monday, content: '手写日报' })
    complete('手写之后完成', monday, localTime(1, 10))

    expect(summary.get(monday).days[0]).toMatchObject({ source: 'manual', content: '手写日报', updatedAt: localTime(1, 9) })
    expect(summary.list()[0]).toMatchObject({ weekStart: monday, reportCount: 1, updatedAt: localTime(1, 9) })
    expect(copy.copy(monday, monday).text).toBe('手写日报')
    expect(daily.get(monday)?.content).toBe('手写日报')
    expect(daily.save({ date: monday, content: '  \n  ' })).toBeNull()
    expect(summary.get(monday).days[0]).toMatchObject({
      source: 'auto',
      content: '已完成：\n1. 自动事项\n2. 手写之后完成'
    })
    expect(reports.listAll()).toEqual([])
  })

  it('编辑已完成待办即时刷新；重复勾选不改日期，取消后重勾按新完成日，删除后不保留虚构日报', () => {
    const { summary, complete, todo, setTime, broadcast } = setupDatabase()
    const monday = '2024-01-01'
    const done = complete('原始文本', monday, localTime(1, 20))
    setTime(localTime(2, 8))
    broadcast.mockClear()
    expect(todo.setStatus({ id: done.id, completed: true }).completedAt).toBe(localTime(1, 20))
    expect(broadcast).not.toHaveBeenCalled()
    todo.updateContent({ id: done.id, content: '新文本' })
    expect(summary.get(monday).days[0]).toMatchObject({
      source: 'auto', content: '已完成：\n1. 新文本', updatedAt: localTime(2, 8)
    })
    todo.setStatus({ id: done.id, completed: false })
    expect(summary.list()).toEqual([])
    todo.setStatus({ id: done.id, completed: true })
    expect(summary.get(monday).days[1]).toMatchObject({ source: 'auto', content: '已完成：\n1. 新文本' })
    expect(summary.get(monday).days[0].source).toBeNull()
    todo.delete({ id: done.id })
    expect(summary.get(monday).reportCount).toBe(0)
  })

  it('保持周一至周五的汇总范围，不删除手写的周末日报', () => {
    const { summary, daily, complete } = setupDatabase()
    daily.save({ date: '2024-01-06', content: '周六手写，保留在日报编辑页' })
    complete('周日完成', '2024-01-05', localTime(7, 10))
    expect(summary.get('2024-01-01').reportCount).toBe(0)
    expect(summary.list()).toEqual([])
    expect(daily.get('2024-01-06')?.content).toBe('周六手写，保留在日报编辑页')
  })
})
