<template>
  <div class="settings-group-title">
    <h2>AI 工作记录 · MCP</h2>
    <p>Claude Code、TRAE 等本机编码工具可提交摘要和润色草稿。默认关闭，仅本机连接。</p>
  </div>
  <div>
    <div class="setting-row">
      <div class="setting-copy">
        <strong>本地 MCP 服务</strong>
        <span v-if="status">{{ status.listening ? '运行中 · ' + status.url : status.enabled ? status.error || '启动中…' : '已关闭' }}</span>
        <span v-else>正在读取状态…</span>
      </div>
      <label class="switch">
        <input type="checkbox" :checked="status?.enabled ?? false" :disabled="!status || busy" aria-label="启用本地 MCP" @change="toggle" />
        <span class="switch-track"></span>
      </label>
    </div>
    <div v-if="status?.enabled" class="setting-row">
      <div class="setting-copy">
        <strong>连接配置</strong>
        <span>复制到编码工具的 MCP 配置。须保持周报便签运行；配置包含本机访问令牌，不要提交到 Git 或分享。</span>
      </div>
      <div class="mcp-buttons">
        <button class="btn" type="button" :disabled="busy || !status.listening" @click="copy('claude')">复制 Claude 配置</button>
        <button class="btn" type="button" :disabled="busy || !status.listening" @click="copy('trae')">复制 TRAE 配置</button>
        <button class="btn btn-quiet" type="button" :disabled="busy" @click="rotate">重置令牌</button>
      </div>
    </div>
    <p v-if="status?.enabled" class="mcp-tip">仅允许连接的 Agent 读取指定日期的工作记录和完成待办；润色草稿须由你采纳。不会读取手写日报或上传源代码。</p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { LocalMcpStatusDTO } from '../../shared/types'
import { api, reportError } from '../api/desktop'
import { toast } from '../api/toast'

const status = ref<LocalMcpStatusDTO | null>(null)
const busy = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
let disposed = false
let request = 0
async function refresh(): Promise<void> {
  const current = ++request
  try {
    const next = await api.getMcpStatus()
    if (!disposed && current === request) status.value = next
  } catch (error) { if (!disposed && current === request && !status.value) reportError(error) }
}
async function toggle(event: Event): Promise<void> {
  const enabled = (event.target as HTMLInputElement).checked
  if (busy.value) return
  busy.value = true
  request++
  try { status.value = await api.setMcpEnabled(enabled) } catch (error) { reportError(error) }
  finally { busy.value = false; void refresh() }
}
async function copy(client: 'claude' | 'trae'): Promise<void> {
  try { await api.copyMcpConfig(client); toast.success('配置已复制，请仅粘贴至本机 MCP 设置') }
  catch (error) { reportError(error) }
}
async function rotate(): Promise<void> {
  if (!window.confirm('重置后旧配置立即失效，需要在所有编码工具中重新粘贴配置。继续？')) return
  busy.value = true
  request++
  try { status.value = await api.rotateMcpToken(); toast.success('令牌已重置') }
  catch (error) { reportError(error) }
  finally { busy.value = false; void refresh() }
}
onMounted(() => { void refresh(); timer = setInterval(() => { if (!busy.value) void refresh() }, 1500) })
onUnmounted(() => { disposed = true; if (timer) clearInterval(timer) })
</script>

<style scoped>
/* match settings page layout, whose scoped styles do not cross component boundaries */
.settings-group-title h2 { margin: 0 0 4px; font-size: 18px; }
.settings-group-title p, .setting-copy span, .mcp-tip { color: var(--text-muted); font-size: 12px; line-height: 1.6; }
.setting-row { display: flex; gap: 12px; align-items: center; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.setting-copy { display: grid; gap: 4px; min-width: 140px; flex: 1; }
.mcp-buttons { display: flex; flex-wrap: wrap; gap: 6px; }
.mcp-tip { margin: 10px 0 0; }
.switch { position: relative; display: inline-flex; cursor: pointer; }
.switch input { position: absolute; opacity: 0; }
.switch-track { width: 36px; height: 20px; border-radius: 20px; background: #b9b9b9; position: relative; }
.switch-track::after { content: ''; position: absolute; width: 16px; height: 16px; top: 2px; left: 2px; background: white; border-radius: 50%; transition: transform .15s; }
.switch input:checked + .switch-track { background: var(--primary, #2563eb); }
.switch input:checked + .switch-track::after { transform: translateX(16px); }
.switch input:focus-visible + .switch-track { outline: 2px solid var(--primary, #2563eb); outline-offset: 3px; }
</style>
