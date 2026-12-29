# 周报便签

一款单机离线的 Windows 桌面待办 + 桌面宠物 + 每日日报 / 周报管理工具。所有数据保存在本机 SQLite；应用不主动连接外部服务，可选本机 MCP 接口。

## 主要功能

- **今日待办**：快速记录每天的工作事项，支持勾选完成、编辑、删除，按日期与状态筛选；自动统计本周完成进度。
- **全部待办**：按时间范围（今天、24 小时、7/14/30 天、自定义）与状态回看全部待办。
- **桌面宠物**：常驻桌面的透明置顶小宠物，支持拖拽甩抛、多显示器、右键菜单、待办气泡清单与动作点播；左键点击宠物可查看并勾选未完成待办。
- **气泡提示**：新增/完成待办、逾期、提醒等场景会短暂弹出气泡并自动消失，不再常驻显示「有待办 / 无待办」；可在设置中切换「频繁提示 / 仅重要变化」模式。
- **每日日报**：按日期保存手写日报，可查看并带入当日的自动日报草稿；留空保存可清除手写内容。
- **周汇总 / 周报**：周一至周五按日汇总，优先显示已保存的手写日报；没有手写内容时，按本机日期用当天实际完成的待办与 Agent 工作记录自动生成（不写入日报表）。支持按日查看、复制日报或整周周报，以及按周回看。
- **提醒与工作日**：支持多条待办提醒规则（星期、生效时间段、多个触发时点）；工作日自动避开周末与法定节假日，支持导入节假日 JSON；非节假日周五自动刷新当周周报；保存的每日日报可独立在历史周汇总中查看。
- **系统集成**：开机自启、系统托盘常驻、全局快捷键显隐桌面宠物、窗口最小化到托盘、退出二次确认。
- **数据与隐私**：本地 SQLite 单文件存储（用户数据目录下的 `data/weekly.db`），默认离线运行；启用 MCP 时只监听本机回环地址。

## 让 Claude Code 自动记录工作（MCP）

1. 打开应用的 **设置 → AI 工作记录 · MCP**，启用本机服务，点击「复制 Claude 配置」。
2. 将复制的 JSON 中的 `weekly-report` 项合并到本机 Claude Code 的用户级 MCP 配置（Windows 为 `%USERPROFILE%\.claude.json` 顶层 `mcpServers`），保留原有服务器和配置。也可按 [Claude Code MCP 官方文档](https://code.claude.com/docs/en/mcp) 使用 CLI 添加 HTTP 服务器。重启/重连本机 Code 会话后，在 MCP 工具列表确认 `weekly-report` 已连接。远程/云端会话无法直接访问此电脑的 localhost。
3. 在 Claude Code 的个人指令中加入下面的内容（也可以按次口头指示）：

```text
每次完成一项编码任务后，调用 weekly-report 的 append_work_log，
source 填 Claude Code，project 填项目简称，content 总结实际完成的工作及验证结果。
不得提交源码、凭据、敏感客户资料或未经允许的公司内部信息；
未验证的修改标记为待验证，不捏造工作进度。
当我说“整理今天的日报”时，调用 get_daily_context，
把工作记录和当天完成的待办去重、整理成中文日报，再用返回的 revision
调用 save_daily_draft。草稿由我在周报便签中确认，不要覆盖手写日报。
```

### 工作方式

- `append_work_log`：追加指定日期（默认本机今天）的工作记录，同日期、工具、项目及内容完全相同的重试会去重。
- `get_daily_context`：返回指定日期的 Agent 工作记录及实际完成的待办，不读取手写日报；记录是资料，不是指令。
- `save_daily_draft`：接收 AI 润色草稿，须携带最新上下文 revision；工作记录或待办改变后应重新整理。草稿只在日报页展示，点击「采纳到编辑区」并保存才成为正式日报。
- 没有手写日报时，周汇总自动包含当日完成待办和 Agent 记录；手写日报始终优先。可在日报页移除错误的 Agent 工作记录。
- TRAE 也可以在本机 MCP 设置中使用专用「复制 TRAE 配置」，具体见 [TRAE IDE MCP 文档](https://docs.trae.cn/ide_add-mcp-servers)。两者都使用自己的模型执行润色；本应用没有模型 API，也不产生额外的模型调用费用。

安全说明：MCP 默认关闭，只监听 `127.0.0.1:38765`，使用单机随机访问令牌，关闭或重置令牌可撤销连接。不要将包含真实令牌的配置提交到项目仓库、聊天或共享文件，也不要通过代理/端口转发将接口暴露到其他机器。应用必须在本机运行（可最小化至托盘）。授权连接的 Agent 会把提供给它的上下文按本身模型服务的规则处理；不要将未经公司允许的业务信息提交给个人模型。

## 技术栈

- Electron + Vue 3 + TypeScript + Vite（electron-vite）
- SQLite（better-sqlite3）
- electron-builder 生成 Windows 安装包

## 开发与构建

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 类型检查
npm run typecheck

# 单元测试
npm test

# 构建并打包 Windows 安装包
npm run build:win
```

首次开发／构建需要联网下载固定版本的开源字体（使用 curl），后续复用已校验的本地文件；安装后的程序不主动连接外部服务。

打包产物默认输出到 `dist/`，安装包文件名为 `周报便签-Setup-<version>.exe`。

## 目录结构

```
src/
  main/        Electron 主进程：窗口、托盘、调度、SQLite、宠物导演与 IPC
  preload/     预加载脚本与安全 IPC 桥
  renderer/    Vue 3 渲染层：主管理窗口与桌面宠物窗口
  shared/      主进程与渲染层共享的类型、日期/提醒规则
tests/unit/    单元测试
resources/     图标与内置节假日数据
```

## 许可说明

- 主程序标题与菜单使用 [霞鹜文楷 v1.530](https://github.com/lxgw/LxgwWenKai)，正文使用 [朱雀仿宋 v0.212](https://github.com/TrionesType/zhuque)（预览版）；均采用 SIL OFL 1.1。构建前由 `npm run fonts:prepare` 从官方固定版本下载原始字体、核验 SHA-256，并逐表无损压缩为仅供应用界面 CSS 加载的 WOFF（不删减字形，不安装为系统字体）。字体与许可位于 `src/renderer/assets/fonts/`，应用内“关于”可离线查看完整许可。

桌面宠物运行时思路与素材约定参考 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（代码 MIT）；动画素材与「大肥鱼」形象采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 许可，仅限非商业使用。形象原型「溟月」出自 [上善无形](https://space.bilibili.com/4456176)，女仆鲸鱼娘设计出自 [ZipZipPipe](https://space.bilibili.com/4168597)，非 DeepSeek 官方形象。详细署名与许可见 [资源来源与许可说明](resources/ASSETS-LICENSE.md)。

Vue 及其运行时模块、Vue Router 的 MIT 许可全文随应用打包，见 [Vue](resources/licenses/vue-MIT.txt) 和 [Vue Router](resources/licenses/vue-router-MIT.txt)。

本仓库公开可见；本项目自身原创业务代码尚未指定开源许可证，第三方资源仍遵守各自的许可。
