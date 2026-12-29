import Database from 'better-sqlite3'
import { createServer } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { migrate } from '../../src/main/db/migrate'
import { DailyReportRepository } from '../../src/main/repositories/dailyReportRepository'
import { AgentWorkRepository } from '../../src/main/repositories/agentWorkRepository'
import { AgentWorkService } from '../../src/main/services/agentWorkService'
import { SettingRepository } from '../../src/main/repositories/settingRepository'
import { TodoRepository } from '../../src/main/repositories/todoRepository'
import { SummaryService } from '../../src/main/services/summaryService'
import { LocalMcpServer, runMcpMessage } from '../../src/main/mcp/localMcp'

const DATE = '2026-12-29'
const NOW = new Date(2026, 11, 29, 9).getTime()
const cleanups: Array<() => void> = []
afterEach(() => { for (const fn of cleanups.splice(0).reverse()) fn() })

function setup() {
  const db = new Database(':memory:')
  cleanups.push(() => db.close())
  migrate(db)
  const repo = new AgentWorkRepository(db)
  const todos = new TodoRepository(db)
  const reports = new DailyReportRepository(db)
  const broadcast = vi.fn()
  const work = new AgentWorkService(repo, todos, broadcast, () => NOW)
  const summary = new SummaryService(reports, todos, broadcast, () => NOW, repo)
  return { db, repo, work, summary, reports, broadcast }
}

function rpc(method: string, params?: unknown, id = 1) {
  return { jsonrpc: '2.0', id, method, params }
}
function log(content = '完成接口联调') {
  return { source: 'Claude Code', project: 'demo', content }
}

describe('Agent daily work log and draft', () => {
  it('deduplicates retries; keeps records from distinct tools; derived summary respects manual report', () => {
    const { work, summary, reports, broadcast } = setup()
    expect(work.append(log()).inserted).toBe(true)
    expect(work.append(log()).inserted).toBe(false)
    expect(work.append({ ...log(), source: 'TRAE' }).inserted).toBe(true)
    expect(work.context().logs).toHaveLength(2)
    expect(broadcast).toHaveBeenCalledWith('summary:changed', { weekStart: '2026-12-28' })
    expect(summary.get().days[1].content).toContain('[demo · Claude Code]')
    expect(summary.get().days[1].content).toContain('[demo · TRAE]')
    expect(summary.list()[0].reportCount).toBe(1)
    reports.upsert({ date: DATE, content: '我的日报', now: NOW })
    expect(summary.get().days[1].content).toBe('我的日报')
    reports.delete(DATE)
    expect(summary.get().days[1].content).toContain('完成接口联调')
  })

  it('drafts never overwrite manual content and are stale after append or removal', () => {
    const { work, reports, summary } = setup()
    reports.upsert({ date: DATE, content: '手写内容', now: NOW })
    const first = work.append(log())
    const context = work.context()
    expect(work.saveDraft({ revision: context.revision, content: '完成接口联调。' })).toEqual({ date: DATE, saved: true })
    expect(work.context().draftStale).toBe(false)
    expect(reports.get(DATE)?.content).toBe('手写内容')
    expect(summary.get().days[1].content).toBe('手写内容')
    work.append(log('测试通过'))
    expect(work.context().draftStale).toBe(true)
    expect(() => work.saveDraft({ revision: context.revision, content: '旧内容' })).toThrow()
    work.remove(DATE, first.log.id)
    expect(work.context().logs.map((row) => row.content)).toEqual(['测试通过'])
  })

  it('validates dates, length and required data; rejects unavailable context and empty draft', () => {
    const { work } = setup()
    expect(() => work.append({ ...log(), date: '2026-12-30' })).toThrow()
    expect(() => work.append({ ...log(), date: '2026-02-30' })).toThrow()
    expect(() => work.append({ ...log(), source: '' })).toThrow()
    expect(() => work.append(log('x'.repeat(1501)))).toThrow()
    expect(() => work.saveDraft({ revision: work.context().revision, content: '虚构' })).toThrow()
  })

  it('supports standard initialize, tool listing, calls, notifications and malformed input without exposing hand-written reports', () => {
    const { work, reports } = setup()
    reports.upsert({ date: DATE, content: 'PRIVATE', now: NOW })
    const initialize = runMcpMessage(rpc('initialize', { protocolVersion: '2025-06-18' }), work, '0.1.8')
    expect(initialize).toMatchObject({ id: 1, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} } } })
    expect(runMcpMessage(rpc('tools/list'), work, '0.1.8')).toMatchObject({ result: { tools: expect.arrayContaining([expect.objectContaining({ name: 'append_work_log' })]) } })
    expect(runMcpMessage(rpc('tools/call', { name: 'append_work_log', arguments: log() }), work, '0.1.8')).toMatchObject({ result: { content: [{ type: 'text', text: expect.stringContaining('完成接口联调') }] } })
    expect(JSON.stringify(runMcpMessage(rpc('tools/call', { name: 'get_daily_context' }), work, '0.1.8'))).not.toContain('PRIVATE')
    expect(runMcpMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }, work, '0.1.8')).toBeUndefined()
    expect(runMcpMessage(rpc('tools/call', { name: 'delete_all' }), work, '0.1.8')).toMatchObject({ error: { code: -32602 } })
    expect(runMcpMessage(rpc('tools/call', { name: 'append_work_log', arguments: { ...log(), arbitrary: true } }), work, '0.1.8')).toMatchObject({ result: { isError: true } })
  })
})

async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolve) })
  const port = (probe.address() as { port: number }).port
  await new Promise<void>((resolve, reject) => probe.close((err) => err ? reject(err) : resolve()))
  return port
}

describe('Local MCP HTTP transport', () => {
  it('defaults off, authenticates, rejects browser Origins, rotates token and shuts down', async () => {
    const { db, work } = setup()
    const mcp = new LocalMcpServer(new SettingRepository(db), work, '0.1.8', await freePort())
    cleanups.push(() => mcp.stop())
    expect(mcp.status().enabled).toBe(false)
    mcp.start()
    expect(mcp.status().listening).toBe(false)
    mcp.setEnabled(true)
    await vi.waitFor(() => expect(mcp.status().listening).toBe(true))
    const config = JSON.parse(mcp.config('claude')).mcpServers['weekly-report']
    const url: string = config.url
    const auth: string = config.headers.Authorization
    const post = (body: unknown, extra: Record<string, string> = {}, authorization = auth) => fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: authorization, 'MCP-Protocol-Version': '2025-06-18', ...extra },
      body: JSON.stringify(body)
    })
    expect((await post(rpc('tools/list'), {}, '')).status).toBe(401)
    expect((await post(rpc('tools/list'), { Origin: 'https://example.com' })).status).toBe(403)
    const response = await post(rpc('tools/call', { name: 'append_work_log', arguments: log() }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ result: { content: [{ type: 'text', text: expect.stringContaining('完成接口联调') }] } })
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202)
    expect((await fetch(url, { headers: { Authorization: auth } })).status).toBe(405)
    expect((await post(rpc('tools/call', { name: 'append_work_log', arguments: log('x'.repeat(70000)) }))).status).toBe(413)
    mcp.rotateToken()
    expect((await post(rpc('tools/list'))).status).toBe(401)
    const next = JSON.parse(mcp.config('trae')).mcpServers['weekly-report']
    expect(next.type).toBeUndefined()
    expect((await post(rpc('tools/list'), {}, next.headers.Authorization)).status).toBe(200)
    mcp.setEnabled(false)
    expect(mcp.status().listening).toBe(false)
  })
})
