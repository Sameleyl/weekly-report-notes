# 周报便签

一款单机离线的 Windows 桌面待办 + 桌面宠物 + 每日日报 / 周报管理工具。所有数据保存在本机 SQLite，不联网、不上传。

## 主要功能

- **今日待办**：快速记录每天的工作事项，支持勾选完成、编辑、删除，按日期与状态筛选；自动统计本周完成进度。
- **全部待办**：按时间范围（今天、24 小时、7/14/30 天、自定义）与状态回看全部待办。
- **桌面宠物**：常驻桌面的透明置顶小宠物，支持拖拽甩抛、多显示器、右键菜单、待办气泡清单与动作点播；左键点击宠物可查看并勾选未完成待办。
- **气泡提示**：新增/完成待办、逾期、提醒等场景会短暂弹出气泡并自动消失，不再常驻显示「有待办 / 无待办」；可在设置中切换「频繁提示 / 仅重要变化」模式。
- **每日日报**：按日期保存手写日报，可查看并带入当日的自动日报草稿；留空保存可清除手写内容。
- **周汇总 / 周报**：周一至周五按日汇总，优先显示已保存的手写日报；没有手写内容时，按本机日期用当天实际完成的待办自动生成（不写入日报表）。支持按日查看、复制日报或整周周报，以及按周回看。
- **提醒与工作日**：支持多条待办提醒规则（星期、生效时间段、多个触发时点）；工作日自动避开周末与法定节假日，支持导入节假日 JSON；非节假日周五自动刷新当周周报；保存的每日日报可独立在历史周汇总中查看。
- **系统集成**：开机自启、系统托盘常驻、全局快捷键显隐桌面宠物、窗口最小化到托盘、退出二次确认。
- **数据与隐私**：本地 SQLite 单文件存储（用户数据目录下的 `data/weekly.db`），完全离线运行。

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

首次开发／构建需要联网下载固定版本的开源字体（使用 curl），后续复用已校验的本地文件；安装后的程序仍完全离线。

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
