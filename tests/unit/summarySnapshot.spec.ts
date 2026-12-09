import { describe, expect, it } from 'vitest'
import type { TodoDTO } from '../../src/shared/types'
import { buildSummaryItems } from '../../src/main/services/summarySnapshot'

function todo(
  id: string,
  content: string,
  status: 'open' | 'done',
  todoDate: string,
  createdAt: number,
  completedAt: number | null = null
): TodoDTO {
  return { id, content, status, todoDate, createdAt, updatedAt: createdAt, completedAt }
}

describe('周汇总快照生成', () => {
  const weekStart = '2024-01-01'
  const weekEnd = '2024-01-05'

  it('按状态分组并排序：done 按完成时间、open 按创建时间', () => {
    const items = buildSummaryItems(
      [
        todo('a', '未完成-晚创建', 'open', '2024-01-02', 300),
        todo('b', '已完成-晚完成', 'done', '2024-01-03', 100, 2_000),
        todo('c', '未完成-早创建', 'open', '2024-01-04', 100),
        todo('d', '已完成-早完成', 'done', '2024-01-05', 200, 1_000)
      ],
      weekStart,
      weekEnd
    )

    expect(items.map((item) => item.content)).toEqual([
      '已完成-早完成',
      '已完成-晚完成',
      '未完成-早创建',
      '未完成-晚创建'
    ])
    expect(items.map((item) => item.sortOrder)).toEqual([0, 1, 0, 1])
    expect(items.filter((item) => item.status === 'open').every((item) => item.completedAt === null)).toBe(true)
  })

  it('排除周末与非当周待办', () => {
    const items = buildSummaryItems(
      [
        todo('a', '当周', 'open', '2024-01-03', 1),
        todo('b', '周六', 'open', '2024-01-06', 1),
        todo('c', '上周', 'open', '2023-12-29', 1)
      ],
      weekStart,
      weekEnd
    )
    expect(items.map((item) => item.todoId)).toEqual(['a'])
  })

  it('空周返回空数组', () => {
    expect(buildSummaryItems([], weekStart, weekEnd)).toEqual([])
  })
})
