import type { AgentWorkService } from '../../services/agentWorkService'
import type { LocalMcpServer } from '../../mcp/localMcp'
import { handle } from '../handle'
import { validateDailyReportGet, validateNoInput, validateSetEnabled } from '../validate'
import { AppError, ERROR_CODES } from '../../../shared/errors'

export function registerAgentWorkChannels(work: AgentWorkService, mcp: LocalMcpServer, copy: (text: string) => void): void {
  handle('agentWork:context', validateDailyReportGet, ({ date }) => work.context(date))
  handle('agentWork:remove', (payload) => {
    const { date } = validateDailyReportGet(payload)
    const id = (payload as { id?: unknown }).id
    if (typeof id !== 'string' || !id || id.length > 80) throw new AppError(ERROR_CODES.VALIDATION_001, '非法工作记录 ID')
    return { date, id }
  }, ({ date, id }) => work.remove(date, id))
  handle('mcp:getStatus', validateNoInput, () => mcp.status())
  handle('mcp:setEnabled', validateSetEnabled, ({ enabled }) => mcp.setEnabled(enabled))
  handle('mcp:rotateToken', validateNoInput, () => mcp.rotateToken())
  handle('mcp:copyConfig', (payload) => {
    const client = (payload as { client?: unknown } | null)?.client
    if (client !== 'claude' && client !== 'trae') throw new AppError(ERROR_CODES.VALIDATION_001, '未知 MCP 客户端')
    return { client }
  }, ({ client }) => {
    copy(mcp.config(client))
    return { copied: true }
  })
}
