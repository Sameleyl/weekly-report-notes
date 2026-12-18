# 系统设计 — 桌面待办组件（desktop-widget）

> 档位：Standard ｜ design-mode：direct
> 变更：`desktop-widget`（新增常驻桌面待办组件）
> 上游：`proposal.md` + `specs/desktop-widget/spec.md`（需求分身产出，未经代拟）
> 代码证据基线：2026-12-10 对 `weekly-report-notes` 仓库的实读（Electron 主进程 / preload / Vue 渲染层 / SQLite / IPC / 托盘 / 原型 `闭环原型`）
> 契约形态：Standard 档，接口契约并入本文第 7 章（五要素齐全），不单独产出 `contracts.md`

---

## 1. Context

### 1.1 背景

周报便签已具备待办记录、工作日提醒、周度汇总能力，但所有操作都必须先打开主窗口，高频"随手记一条、随手划掉一条"场景路径过长。本次变更新增一个常驻桌面的极简待办组件，不打开主窗口即可完成待办全生命周期操作（proposal §Why/AS-IS）。

### 1.2 当前状态（代码证据）

| # | 现状 | 证据 |
|---|------|------|
| 1 | 主进程单实例启动，`bootstrap → init` 中打开 SQLite、装配 Repository/Service、注册 IPC、创建主窗口与托盘、启动调度器 | [src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts#L85-L190) |
| 2 | 主窗口 `frameless`、关闭时 `preventDefault + hide`（托盘常驻），仅 `isQuitting()` 为真才真正关闭 | [src/main/windows/mainWindow.ts](file:///d:/utils/周报便签/src/main/windows/mainWindow.ts#L10-L57)、[src/main/windows/lifecycle.ts](file:///d:/utils/周报便签/src/main/windows/lifecycle.ts#L1-L9) |
| 3 | 托盘菜单为静态模板：打开主窗口 / 手动生成当周汇总 / 开机自启 / 退出（退出带二次确认） | [src/main/system/tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts#L16-L46)、[src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts#L68-L81) |
| 4 | 开机自启通过 `--autostart` 参数写入登录项；自启时主窗口 `ready-to-show` 不 show | [src/main/system/loginItem.ts](file:///d:/utils/周报便签/src/main/system/loginItem.ts#L8-L42)、[src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts#L160-L163) |
| 5 | IPC 采用"通道白名单 + 统一信封 + 入参校验器"：`IPC_CHANNELS` 白名单、`handle(channel, validate, fn)`、`ok/fail` 统一 `Envelope` | [src/shared/types.ts](file:///d:/utils/周报便签/src/shared/types.ts#L105-L172)、[src/main/ipc/handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts#L1-L18)、[src/main/ipc/error.ts](file:///d:/utils/周报便签/src/main/ipc/error.ts#L1-L41) |
| 6 | preload 只暴露 `invoke`（受白名单限制）与 `on/off`（受事件白名单限制），渲染层零 Node 权限 | [src/preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts#L1-L40) |
| 7 | 待办写操作全部经 `TodoService`：内容 trim + 500 字上限 + 所属日期校验，写后广播 `todo:changed` | [src/main/services/todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L14-L65) |
| 8 | 广播 `createEventBus()` 遍历 `BrowserWindow.getAllWindows()` 逐窗口 `webContents.send`，天然支持多窗口同步 | [src/main/system/eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts#L1-L18) |
| 9 | 既有查询能力可满足组件分组：`todo:list {filter:'open'}` 取全部未完成，`{filter:'day', date}` 取当天全部（含已完成） | [src/main/services/todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L67-L90)、[src/main/repositories/todoRepository.ts](file:///d:/utils/周报便签/src/main/repositories/todoRepository.ts#L30-L60) |
| 10 | 本地键值设置表 `app_setting(key, value, updated_at)` + `SettingRepository.get/set` 可承载窗口状态，无需新表 | [src/main/db/schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts#L1-L66)、[src/main/repositories/settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts#L1-L46) |
| 11 | 渲染层为单 HTML（`src/renderer/index.html`）+ Vue 3.5.47 + hash 路由 + `AppLayout` 侧栏壳；构建入口仅 `index.html` | [electron.vite.config.ts](file:///d:/utils/周报便签/electron.vite.config.ts#L1-L31)、[src/renderer/index.html](file:///d:/utils/周报便签/src/renderer/index.html)、[src/renderer/App.vue](file:///d:/utils/周报便签/src/renderer/App.vue) |
| 12 | 渲染层数据层：`api.invoke` 封装 + `subscribe('todo:changed')` + 100ms 防抖重载 | [src/renderer/api/desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts#L15-L55)、[src/renderer/stores/useTodos.ts](file:///d:/utils/周报便签/src/renderer/stores/useTodos.ts#L128-L160) |
| 13 | 最新原型 `widget.html`/`widget.js` 已更新为"标题栏「＋」→ 列表顶部空白行 → 回车创建"，并含右键菜单（显隐/透明度滑块/打开主窗口/退出）、折叠已完成、空/加载/错误态 | [widget.html](file:///d:/utils/周报便签/openspec/sdlc-agent/原型设计分身/周报便签/widget.html)、[widget.js](file:///d:/utils/周报便签/openspec/sdlc-agent/原型设计分身/周报便签/assets/widget.js) |

### 1.3 约束与来源

| 约束 | 内容 | 来源 |
|------|------|------|
| C-1 | 独立无边框 `BrowserWindow`：`frame:false`、`skipTaskbar:true`、不置顶、可被覆盖 | DC-1 / proposal §What Changes |
| C-2 | 组件与主窗口并存；关主窗口组件仍驻留；仅托盘"退出"结束应用 | DC-2 / specs "组件常驻桌面与窗口形态" |
| C-3 | 自启即显示组件；托盘菜单与组件右键菜单均可显隐 | DC-3 / specs "组件显隐控制" |
| C-4 | 行内编辑：回车/失焦保存、ESC 取消；删除免确认 | DC-4 / specs "组件内行内编辑/删除" |
| C-5 | 复用同一 SQLite 与既有 todo IPC，写后广播使多窗口实时同步 | DC-5 / proposal §Impact |
| C-6 | 位置/宽度/不透明度持久化并恢复；多显示器尽量回原屏，不可达回退主屏可见区 | DC-6 / specs "组件窗口状态持久化" |
| C-7 | 宽度可拖拽；高度随内容自适应，超屏高上限内部滚动 | DC-7 / specs 同上 |
| C-8 | 无边框圆角卡片；背景不透明度可调；顶部可拖动 | DC-8 / 原型 |
| C-9 | 显隐/透明度/打开主窗口/退出统一放右键菜单；组件内无"展开"按钮 | DC-9 / specs "组件右键菜单" |
| C-10 | 组件零网络请求，数据仅本机 | DC-10 / specs "本地数据与离线可用" |
| C-11 | 既有提醒、周汇总、主窗口、托盘、自启行为不变 | DC-11 / proposal §Impact |
| C-12 | 技术栈版本锁定：Electron ^45.6.2、Vue ^3.5.47、vue-router ^4.6.5、better-sqlite3 ^13.2.0、electron-vite ^6.0.0、vitest ^5.1.2（`npm view` 取证 2026-12-09） | [package.json](file:///d:/utils/周报便签/package.json#L24-L34) |
| C-13 | 渲染层 CSP 为 `default-src 'self'`，组件页不得引入外链资源 | [src/renderer/index.html](file:///d:/utils/周报便签/src/renderer/index.html#L6-L9) |

---

## 2. Goals / Non-Goals

### Goals

- G1 新增独立组件窗口，随应用启动即显示，不置顶、不占任务栏，关主窗口后驻留（C-1/C-2/C-3）。
- G2 组件内完成待办新增（仅当天）、行内编辑、完成切换、免确认删除，全部复用既有 todo IPC 与 `todo` 数据（C-4/C-5）。
- G3 组件按"今日未完成 / 历史未完成（日期升序）/ 今日已完成（默认折叠）"分组，历史已完成不展示（specs "组件内容分组与排序"）。
- G4 组件与主窗口双向实时同步，无需手动刷新（specs "组件与主窗口数据实时同步"）。
- G5 位置、宽度、不透明度持久化并在重启后恢复；高度随内容自适应、超屏高内部滚动；多显示器回退策略（C-6/C-7）。
- G6 托盘菜单与组件右键菜单提供显隐、透明度、打开主窗口、退出；组件内无展开按钮（C-9）。

### Non-Goals

- 不新增数据表、字段、索引，不做数据迁移（proposal §Impact）。
- 不引入网络、账号、云同步、多端（C-10）。
- 不改变既有提醒时点、周汇总生成规则、主窗口页面与布局、托盘既有菜单项语义（C-11）。
- 不做组件内补记其他日期、回收站/撤销删除、置顶、任务栏缩略图、快捷键显隐（proposal §待确认 5/6）。
- 不重做原型视觉体系，按原型 token 落地（C-8）。

---

## 3. Decisions

### D1 · 组件采用独立 `BrowserWindow` + 独立渲染入口，而非主窗口内新增路由/视图

- **决策**：新增 `src/main/windows/widgetWindow.ts` 创建独立无边框窗口；渲染层新增第二入口 `src/renderer/widget.html` + `src/renderer/widget/main.ts` + `WidgetApp.vue`，不挂载 `AppLayout` 壳与 hash 路由。
- **理由**：组件要求"不占任务栏、无边框、可被覆盖、关主窗口后驻留"（C-1/C-2），主窗口内视图无法满足多窗口生命周期；独立入口避免把侧栏壳、路由和主窗口快捷键带进组件，包体更小、启动更快。`electron.vite.config.ts` 已支持 rollup 多入口，追加 `widget.html` 成本低。
- **替代方案**：① 复用 `index.html` + `?view=widget` 由 `App.vue` 分支渲染 —— 会复用 `AppLayout`/`router` 初始化与全局样式，组件窗口首屏与主窗耦合，且后续主窗路由变化易污染组件；② `BrowserView`/`WebContentsView` 嵌入主窗口 —— 无法在关闭主窗口后独立驻留。均拒绝。
- **证据**：现状第 2/11 条。
- **实现义务**：D1 → 新增窗口模块、渲染入口、构建入口三处改动。

### D2 · 数据层零新增：复用既有 todo IPC 与 `todo:changed` 广播

- **决策**：组件的新增/编辑/删除/完成切换直接调用 `todo:create|update|delete|setStatus`；列表用两次既有查询：`todo:list {filter:'open'}`（全部未完成）+ `todo:list {filter:'day', date: 今天}`（当天全部，含已完成），分组在渲染层完成。订阅既有 `todo:changed` 事件重载。
- **理由**：`TodoService.create` 已实现"content trim + 500 字上限 + 无 todoDate 时默认今天"（现状第 7 条），完全满足组件"仅记当天"；`createEventBus` 已向所有窗口广播（现状第 8 条），主窗口与组件可互为触发者，无需新增同步通道；两次查询的组合恰好覆盖三种分组，避免新增 repository 方法/通道带来的契约面扩大。
- **替代方案**：① 新增 `todo:listWidget` 聚合接口 —— 需要在 shared types、preload 白名单、service、repository 各加一层，收益仅是少一次调用；② 组件直接读 SQLite（绕过 IPC）—— 违反"主进程独占读写、渲染层零 Node 权限"（现状第 6 条），且破坏广播同步。均拒绝。
- **证据**：现状第 5/7/8/9 条。
- **实现义务**：D2 → 组件数据组合逻辑（`useWidgetTodos`）与订阅重载；不新增 todo 通道。

### D3 · 窗口状态持久化复用 `app_setting` 键值，不新建表、不改 schema

- **决策**：在 `app_setting` 写入两个键：`widget.bounds`（JSON `{x,y,width}`，高度不持久化，由内容自适应）与 `widget.opacity`（整数 40–100）。由新增 `WidgetStateService` 封装读写、默认值与边界钳制。
- **理由**：`app_setting` 已是通用键值表且被 `SettingRepository.get/set` 支撑（现状第 10 条），符合 Non-Goals"不新增表"；`schema_version` 保持 v1，无迁移风险。
- **替代方案**：① 新增 `widget_setting` 表 —— 无必要，违反 Non-Goals；② 使用 `electron-store`/独立 JSON 文件 —— 引入新依赖与第二存储介质，与"数据同源、单库"口径冲突。均拒绝。
- **证据**：现状第 10 条。
- **实现义务**：D3 → `WidgetStateService` + 两个键的读写与容错（坏 JSON 回落默认值）。

### D4 · 高度自适应 = 渲染层测量内容高度 + 主进程 `setBounds` 钳制，宽度由自定义拖拽手柄调整

- **决策**：渲染层在列表渲染后测量内容 `scrollHeight`，防抖 32ms 调 `widget:setContentHeight`；主进程以当前显示器 `workArea` 计算 `maxHeight = workArea.height - 24`，高度取 `clamp(measured, 120, maxHeight)` 后 `setBounds({height})`，内容超出由列表容器内部滚动（`overflow-y:auto`）。宽度不在窗口层启用原生 resize，而由渲染层右下角手柄拖拽，调 `widget:resizeWidth` 让主进程 `setBounds({width})`，范围 `[280, 520]`。
- **理由**：透明窗口在 Windows 下不支持原生 resize/阴影（Electron 已知限制），必须自定义；高度自适应由内容测量最准确，主进程掌握显示器信息负责钳制，避免渲染层猜测屏幕尺寸。
- **替代方案**：① 固定高度 + 内部滚动 —— 不满足"高度随内容自适应"（C-7）；② 渲染层直接 `window.resizeTo` —— Chromium 渲染进程无窗口尺寸控制权，且会被沙箱拦截。均拒绝。
- **证据**：现状第 1/2 条窗口 API 使用方式；C-7。
- **实现义务**：D4 → `widget:setContentHeight`、`widget:resizeWidth` 两通道 + 渲染层测量/拖拽逻辑 + 内部滚动兜底。

### D5 · "背景不透明度"用 CSS 背景色 alpha 实现，不用 `BrowserWindow.setOpacity`

- **决策**：窗口 `transparent:true`、`backgroundColor:'#00000000'`，卡片背景 `rgba(255,255,255,α)`，α 来自 `widget.opacity`（40–100，步长 2）。透明度滑块改动时先本地即时生效，防抖 200ms 持久化（`widget:setOpacity`）。
- **理由**：`setOpacity` 会连同文字、图标一起透明，语义是"整窗不透明度"，不满足"背景不透明度"；CSS 背景 alpha 只影响卡片底，文字保持清晰，且与原型一致（`--widget-bg: rgba(255,255,255,.92)`）。
- **替代方案**：① `setOpacity` —— 语义错误；② 非透明窗口 + 纯色背景 —— 无法实现圆角外透明与可调背景。均拒绝。
- **证据**：原型 `widget.html` 内联 `--widget-bg`、`widget.js::applyOpacity`；C-8。
- **实现义务**：D5 → 窗口透明配置 + 渲染层 CSS 变量 + 持久化通道。
- **已知风险**：透明窗口无原生阴影、Windows 关闭 DWM 时透明失效 → 见 R1/R2 及兜底（不透明度下调到 100 时可退化为纯白卡）。

### D6 · 新增待办入口以最新原型为准："＋ → 列表顶部空白行 → 回车创建"（specs 偏离）

- **specs 原文**：Requirement "组件内新增当天待办" 描述为"组件顶部输入框中输入文本并提交"；验收标准 2 为"在组件顶部输入框输入文本并回车"。
- **design 修正值**：标题栏右侧「＋」按钮 → 在"今日待办"分组顶部生成一行空白输入行（仅当点击时出现）；输入非空回车创建，空白回车或 ESC 收起不创建；创建后输入行收起。
- **修正依据**：用户 2026-12-10 明确"以新原型为准"；最新原型 `widget.html`（无 composer 输入区，标题栏含 `＋`）与 `widget.js::startAdd/commitDraft` 即此形态；组件定位"极简"，常驻输入框会持续占用纵向空间。
- **影响**：验收标准 2 的执行步骤改为"点「＋」→ 输入 → 回车"；数据口径（所属日期=当天、状态=未完成、空内容不创建）不变；tasks 按本条落实现。
- **实现义务**：D6 → 空白行状态机（adding）与回车/ESC/失焦处理。

### D7 · 隐藏状态仅本次运行有效，不持久化（specs 偏离）

- **specs 原文**：Scenario "应用启动后组件自动显示" 含前置"且组件未被用户之前隐藏"；Requirements 另述"隐藏状态在本次运行期间保持不变"。
- **design 修正值**：隐藏标志只存在主进程内存（`widgetVisible`），不写 `app_setting`；每次应用启动（含开机自启）组件默认显示，用户隐藏仅在本次会话生效。
- **修正依据**：用户 2026-12-10 确认"仅本次运行有效"；与验收标准 1"应用启动（含开机自启）后，桌面上直接显示待办组件"一致，避免"用户忘记曾隐藏导致长期看不到组件"。
- **影响**：持久化键仅 `widget.bounds`/`widget.opacity`；托盘"显示待办组件"复选项状态每次启动为选中。
- **实现义务**：D7 → 无 `widget.hidden` 持久化写入点；启动恒显示。

### D8 · 组件右键菜单"打开主窗口/退出应用"复用既有能力，仅新增打开主窗口通道

- **决策**：`widget:openMain` 新通道内部调用既有 `showMainWindow()`（已处理最小化恢复与聚焦）；"退出应用"复用既有 `settings:quit`（`quitNow`，无二次确认，与设置页语义一致，托盘退出仍保留二次确认）。
- **理由**：`showMainWindow` 已覆盖"打开或聚焦"（现状第 2 条）；`settings:quit` 已是渲染层合法退出入口，避免新增重复语义通道。右键菜单本身是"右键 + 点击"两步操作，误触概率低。
- **替代方案**：① 新增 `widget:quit` 走托盘二次确认 —— 与设置页退出不一致，且对话框可能在透明窗口上层定位异常；② 组件菜单打开主窗口复用 `window:*` 通道 —— 它们只作用于发起窗口（`BrowserWindow.fromWebContents`），无法控制主窗口。均拒绝。
- **证据**：现状第 2/5 条、[src/main/ipc/channels/window.ts](file:///d:/utils/周报便签/src/main/ipc/channels/window.ts#L1-L36)、[src/main/ipc/channels/settings.ts](file:///d:/utils/周报便签/src/main/ipc/channels/settings.ts#L13-L19)。
- **实现义务**：D8 → `widget:openMain`；退出复用 `settings:quit`。

### D9 · 托盘新增"显示待办组件"复选项，菜单重建以同步勾选态

- **决策**：`createTray` 依赖新增 `getWidgetVisible(): boolean` 与 `toggleWidget(visible: boolean): void`；菜单模板插入复选项"显示待办组件"（`checked = getWidgetVisible()`），点击后切换并重建菜单（`tray.setContextMenu`）以刷新勾选态与"隐藏/显示"文案。
- **理由**：`tray.ts` 现为一次性静态模板（现状第 3 条），显隐是可变状态，需要重建菜单；复选项比纯命令项更能表达当前状态（R6 缓解）。
- **替代方案**：纯命令项"显示/隐藏待办组件"不显示状态 —— 用户无法判断当前是否可见，体验差。拒绝。
- **实现义务**：D9 → tray 依赖扩展 + 菜单重建函数 + 组件显隐后触发刷新。

### D10 · 组件窗口关闭行为与主窗口一致：`preventDefault + hide`，仅退出结束

- **决策**：组件窗口监听 `close`：`isQuitting()` 为假时 `preventDefault()` 并 `hide()`；`isQuitting()` 为真时正常关闭。`closed` 时清理引用。
- **理由**：C-2 要求关闭主窗口后组件驻留、仅托盘退出结束；与主窗口既有策略一致（现状第 2 条），避免 Alt+F4 意外销毁组件导致状态丢失。
- **实现义务**：D10 → 窗口生命周期事件处理。

### D11 · 隐藏用 `hide()` 保留窗口实例，不销毁重建

- **决策**：显隐切换统一 `show()/hide()`；不调用 `destroy()`、不重建 `BrowserWindow`。
- **理由**：保留渲染层状态（折叠态、滚动位置、草稿），显隐切换无白屏闪烁；`skipTaskbar` 下隐藏不残留任务栏项。
- **替代方案**：销毁后重建 —— 每次显隐都重新走 `loadURL` 与数据拉取，体验差且增加启动抖动。拒绝。

---

## 4. 后端中心归属决策

**N/A（附理由）**：本变更为单机单仓库（`project-profile.yaml` 仅一个 `fullstack` 仓库 `weekly-report-notes`，`center_types=[BSV]` 为本地业务与数据服务，无 PSV/其他中心），不存在跨中心数据归属与调用链问题。数据写入仍由主进程 `TodoService → TodoRepository → todo 表` 单点负责（现状第 7 条），组件不引入第二写入口，故无"实施 center 选择"决策。原 backend 分层模板在本项目不适用（`project-profile.yaml` 无 `architecture.backend_layers`）。

---

## 5. 同步/异步处理决策

- **处理模式：全同步**。组件所有写操作都是"IPC 调用 → 主进程 SQLite 事务 → 返回 DTO → 广播"，单库本地读写，无跨系统补偿。
- **判断依据**：既有 `TodoService` 全部方法同步返回 DTO（现状第 7 条）；`better-sqlite3` 为同步驱动，WAL + `busy_timeout=3000`（[src/main/db/index.ts](file:///d:/utils/周报便签/src/main/db/index.ts#L11-L16)）。
- **用户体验影响**：操作即时回显；`ERR_DB_002`（busy）时以 Toast 提示重试，前端不回滚用户输入（编辑态保留）。
- **失败与补偿边界**：不引入异步补偿；失败即失败，由用户重试；窗口状态持久化失败不阻断显隐与交互（降级为本次会话内存态并记日志）。

---

## 6. 详细设计

### 6.1 主进程

#### 6.1.1 窗口模块 `src/main/windows/widgetWindow.ts`（新增）

| 项 | 设计 |
|---|---|
| 导出 | `createWidgetWindow(): BrowserWindow`、`getWidgetWindow(): BrowserWindow \| null`、`showWidgetWindow(): void`、`hideWidgetWindow(): void`、`toggleWidgetWindow(): boolean`、`isWidgetVisible(): boolean` |
| 单例 | 模块级 `widgetWindow`；已存在且未销毁则复用（与 `mainWindow.ts` 同模式） |
| `BrowserWindow` 配置 | `width: 320, height: 420, minWidth: 280, maxWidth: 520, minHeight: 120`；`frame:false`、`transparent:true`、`backgroundColor:'#00000000'`、`resizable:false`、`movable:true`、`skipTaskbar:true`、`alwaysOnTop:false`、`maximizable:false`、`minimizable:false`、`fullscreenable:false`、`show:false`；`webPreferences: { preload, contextIsolation:true, nodeIntegration:false, sandbox:true }`（复用 `preloadPath()` 同款路径） |
| 初始位置 | 从 `WidgetStateService.getBounds()` 取；无记录时默认右下角可见区（`x = workArea.x + workArea.width - width - 24`，`y = workArea.y + workArea.height - height - 24`） |
| 加载 | dev：`${process.env.ELECTRON_RENDERER_URL}/widget.html`；prod：`loadFile(path.join(__dirname,'../renderer/widget.html'))` |
| `ready-to-show` | 非退出态直接 `show()`（D7：启动恒显示） |
| `close` | `isQuitting()` 为假 → `preventDefault + hide`（D10） |
| `moved` / `resized` | 防抖 300ms 调 `WidgetStateService.saveBounds(win.getBounds())`（仅存 `{x,y,width}`） |
| `closed` | 置 `widgetWindow = null` |

#### 6.1.2 窗口状态服务 `src/main/services/widgetStateService.ts`（新增）

| 方法 | 签名 | 行为 |
|---|---|---|
| `constructor` | `(settings: SettingRepository, clock?: () => number)` | 注入键值仓储 |
| `getBounds` | `(): { x:number; y:number; width:number } \| null` | 读 `widget.bounds`，JSON 解析失败/字段非法 → 返回 `null` 并 `logger.warn` |
| `saveBounds` | `(bounds: { x:number; y:number; width:number }): void` | 宽度钳制 `[280,520]`；非法值直接丢弃 |
| `getOpacity` | `(): number` | 读 `widget.opacity`，缺失/非法 → `92`；钳制 `[40,100]` |
| `setOpacity` | `(opacity:number): number` | 钳制后写入并返回生效值 |
| `resolveVisibleBounds` | `(bounds: {x,y,width}, displays: Display[] , primary: Display): {x,y,width}` | `screen.getDisplayMatching` 命中显示器 → 原样返回；否则把窗口左上角钳入主屏 `workArea` 可见区 |
| `getMaxHeight` | `(display: Display): number` | `display.workArea.height - 24`，下限 120 |

> 默认常量：`DEFAULT_OPACITY=92`、`DEFAULT_WIDTH=320`、`MIN_WIDTH=280`、`MAX_WIDTH=520`、`MIN_HEIGHT=120`。

#### 6.1.3 IPC 通道注册 `src/main/ipc/channels/widget.ts`（新增）

沿用 `handle(channel, validate, fn)`（现状第 5 条）。依赖注入接口：

```ts
export interface WidgetChannelDeps {
  getState: () => WidgetStateDTO
  setOpacity: (opacity: number) => { opacity: number }
  resizeWidth: (width: number) => { width: number; height: number }
  setContentHeight: (height: number) => { height: number }
  setVisible: (visible: boolean) => { visible: boolean }
  toggleVisible: () => { visible: boolean }
  openMain: () => { opened: true }
}
```

窗口与状态操作实现落在 `src/main/windows/widgetWindow.ts` + `WidgetStateService`，通道层只做参数校验与委托（与 `channels/window.ts` 同构）。

#### 6.1.4 托盘扩展 `src/main/system/tray.ts`（修改）

接口新增：

```ts
getWidgetVisible: () => boolean
setWidgetVisible: (visible: boolean) => void
```

菜单模板在"打开主窗口"后插入：

```ts
{ label: '显示待办组件', type: 'checkbox', checked: deps.getWidgetVisible(),
  click: (item) => { deps.setWidgetVisible(item.checked); refreshMenu() } }
```

`refreshMenu()` 内部以 `tray.setContextMenu(Menu.buildFromTemplate(nextTemplate))` 重建，组件显隐变化后由 `index.ts` 回调触发刷新。既有菜单项与次序保持（仅新增一项）。

#### 6.1.5 启动装配 `src/main/index.ts`（修改）

`init()` 内在 `createMainWindow()` 之后：

1. 构造 `widgetState = new WidgetStateService(settingRepo)`；
2. `const widget = createWidgetWindow(widgetState)`；
3. `registerIpc` 的依赖新增 `widget` 通道依赖（或单独 `registerWidgetChannels(deps)`）；
4. `createTray` 依赖新增 `getWidgetVisible: () => isWidgetVisible()`、`setWidgetVisible: (v) => { v ? showWidgetWindow() : hideWidgetWindow(); refreshTray() }`；
5. `will-quit` 无需新增处理（`isQuitting` 已置位，窗口随 `app.quit()` 关闭）。

### 6.2 共享契约 `src/shared/types.ts`（修改）

新增 DTO 与通道契约（追加到既有 `IpcContract`，并同步 `IPC_CHANNELS` 白名单）：

```ts
export interface WidgetBoundsDTO { x: number; y: number; width: number }
export interface WidgetStateDTO {
  visible: boolean
  opacity: number
  bounds: WidgetBoundsDTO
  minWidth: number
  maxWidth: number
  maxHeight: number
}

export interface IpcContract {
  // ...既有
  'widget:getState': { input: undefined; output: WidgetStateDTO }
  'widget:setOpacity': { input: { opacity: number }; output: { opacity: number } }
  'widget:resizeWidth': { input: { width: number }; output: { width: number; height: number } }
  'widget:setContentHeight': { input: { height: number }; output: { height: number } }
  'widget:setVisible': { input: { visible: boolean }; output: { visible: boolean } }
  'widget:toggleVisible': { input: undefined; output: { visible: boolean } }
  'widget:openMain': { input: undefined; output: { opened: true } }
}
```

`APP_EVENTS` 不新增：组件复用 `todo:changed`（D2）。preload 无需改动（白名单自动生效，现状第 5/6 条）。

### 6.3 渲染层（新增独立入口）

#### 6.3.1 文件结构

| 文件 | 职责 |
|---|---|
| `src/renderer/widget.html` | 组件页 HTML，含 CSP（同主窗）、`<div id="app">`、`<script type="module" src="./widget/main.ts">` |
| `src/renderer/widget/main.ts` | `createApp(WidgetApp).mount('#app')`，引入 `../styles/base.css` 与 `./widget.css` |
| `src/renderer/widget/WidgetApp.vue` | 组件根：标题栏、分组列表、空/加载/错误态、右键菜单、Toast 宿主 |
| `src/renderer/widget/useWidgetTodos.ts` | 数据组合：两次 `todo:list` 合并 → 三组派生；订阅 `todo:changed` 防抖重载；CRUD 包装 |
| `src/renderer/widget/WidgetTodoRow.vue` | 单条待办：勾选、文本点击进入编辑、悬停编辑/删除、日期标签 |
| `src/renderer/widget/WidgetContextMenu.vue` | 右键菜单：显隐、透明度滑块、打开主窗口、退出 |
| `src/renderer/widget/useAutoHeight.ts` | `ResizeObserver` + `scrollHeight` 测量，防抖 32ms 调 `widget:setContentHeight` |
| `src/renderer/widget/widget.css` | 按原型 token 落地（卡片、行、折叠、菜单、骨架、空/错误态） |
| `electron.vite.config.ts` | renderer `rollupOptions.input` 增加 `widget: resolve('src/renderer/widget.html')` |

#### 6.3.2 数据组合 `useWidgetTodos.ts`

| 成员 | 设计 |
|---|---|
| `state` | `{ loading:boolean; error:string|null; todayOpen:TodoDTO[]; historyOpen:TodoDTO[]; todayDone:TodoDTO[]; collapsed:boolean; adding:boolean; editingId:string|null }` |
| `load()` | `today = todayLocal()`（`src/shared/dateWeek.ts`）；并发 `api.listTodos({filter:'open'})` 与 `api.listTodos({filter:'day', date:today})`；派生：`todayOpen = day 中 status==='open'`；`todayDone = day 中 status==='done'`（按 `completedAt` 倒序）；`historyOpen = open 中 todoDate < today`，按 `todoDate` 升序、同日按 `createdAt` 升序。任一失败 → `error` 置消息并提供"重新读取" |
| `create(content)` | trim 为空 → 保持输入行；否则 `api.createTodo({content})`（不传 todoDate，由 `TodoService` 默认今天），成功收起空白行 |
| `update(id, content)` | trim 为空 → 保持原文并收起编辑；否则 `api.updateTodo` |
| `remove(id)` | `api.deleteTodo`，免确认 |
| `toggle(todo)` | `api.setTodoStatus({id, completed: todo.status === 'open'})` |
| 同步 | `onMounted` 订阅 `subscribe('todo:changed', scheduleReload)`，100ms 防抖重载（复用既有模式） |
| 卸载 | 清理定时器与订阅 |

#### 6.3.3 交互映射（对齐最新原型 `data-action`）

| 原型交互 | 组件行为 | 通道/事件 |
|---|---|---|
| `#新增待办`（标题栏＋） | `adding=true`，今日分组顶部渲染空白行并聚焦 | — |
| 空白行回车 | 非空 → 创建；空白 → 收起 | `todo:create` → `todo:changed` |
| 空白行 ESC | 收起不创建 | — |
| `#开始编辑待办`（点文本/铅笔） | `editingId=id`，渲染输入框并全选 | — |
| 回车保存 / 失焦保存 | 非空保存；空文本保持原文并退出编辑 | `todo:update` |
| ESC | 退出编辑不保存 | — |
| `#切换完成状态`（勾选） | 切换完成；今日完成移入折叠区 | `todo:setStatus` |
| `#删除待办` | 立即删除 + Toast，无确认 | `todo:delete` |
| `#切换已完成折叠` | 展开/收起今日已完成 | — |
| `#显示隐藏组件` | 隐藏窗口（本次运行有效） | `widget:setVisible {visible:false}` |
| `#调节组件透明度` | 实时改 CSS `--widget-bg` alpha，防抖 200ms 持久化 | `widget:setOpacity` |
| `#打开主窗口` | 显示并聚焦主窗口 | `widget:openMain` |
| `#退出应用` | 退出应用（与设置页同语义） | `settings:quit` |
| 右键空白区 | 菜单按光标定位并钳制在窗口内 | — |
| `#加载数据`（错误态重试） | 重新拉取 | `todo:list` ×2 |

#### 6.3.4 布局与视觉（按原型 C-8）

- 卡片：`border-radius:16px`、`border:1px solid rgba(255,255,255,.55)`、`background: var(--widget-bg)`、`backdrop-filter: saturate(180%) blur(20px)`；`--widget-bg: rgba(255,255,255,.92)` 初始由 `widget:getState` 的 `opacity` 换算。
- 标题栏：左侧绿色圆点 + "今日待办"；右侧「＋」和「⋯」按钮；标题栏整体 `-webkit-app-region: drag`，按钮 `no-drag`。
- 分组：`今日待办`（含空白行、未完成）、`历史未完成`（日期标签 `MM/DD · 周X`）、`今日已完成`（折叠按钮 + 计数，默认 `collapsed=true`）。
- 列表区 `overflow-y:auto`；骨架 3 行；空态"当前没有待办"；错误态提供重试。
- 宽度拖拽手柄：右下角 10×10 可视点（`cursor:nwse-resize`），`mousedown` 记录起点，`mousemove` 计算 `screenX` 差值调 `widget:resizeWidth`，`mouseup` 结束；拖拽期禁用列表 hover 选中。
- 菜单：`position:absolute`，按点击坐标 + 尺寸钳制 `[8, innerWidth - w - 8]`；点击空白或 ESC 关闭。
- Toast：复用 `src/renderer/api/toast.ts`（若其依赖主窗宿主动画，则在 WidgetApp 内挂 `ToastHost`）。

#### 6.3.5 前端错误与边界

| 场景 | 表现 |
|---|---|
| `todo:list` 失败 | 错误态 + "重新读取"按钮；不显示空态（避免误判"没有待办"） |
| 创建/更新空内容 | 前端拦截 + 原地提示，不调 IPC |
| 内容超 500 字 | 输入框 `maxlength=500`，超限不可再输入 |
| 更新/删除目标已不存在（`ERR_NOT_FOUND_001`） | Toast 提示"该待办已不存在"，重载列表 |
| `ERR_DB_002` busy | Toast "数据库忙，请稍后重试"，编辑态保留 |
| 窗口状态读取失败 | 主进程回落默认值，渲染层照常可用 |
| 隐藏后再显示 | `show()` 恢复，列表按 `todo:changed`/重载刷新 |

### 6.4 前后端接口契约（渲染层 ↔ 主进程）

> 五要素：通道/路径、入参（字段/类型/必填）、出参、错误码、约束。全部走 `ipcRenderer.invoke`；仅组件窗口可调用（`BrowserWindow.fromWebContents(event.sender)` 校验为组件窗口）。

| # | 通道 | 入参 | 出参 | 错误码 | 约束 |
|---|---|---|---|---|---|
| W-1 | `widget:getState` | 无 | `{visible:boolean, opacity:number, bounds:{x,y,width}, minWidth:280, maxWidth:520, maxHeight:number}` | `ERR_INTERNAL_001` | 组件挂载时调用一次 |
| W-2 | `widget:setOpacity` | `opacity:number` 必填，40–100 整数 | `{opacity:number}` | `ERR_VALIDATION_001`（越界/非数字）、`ERR_IO_001`（写入失败） | 防抖 200ms；写失败返回旧值并保留内存值 |
| W-3 | `widget:resizeWidth` | `width:number` 必填 | `{width:number, height:number}` | `ERR_VALIDATION_001` | 主进程钳制 `[280,520]`，返回实际宽度与当前高度 |
| W-4 | `widget:setContentHeight` | `height:number` 必填 | `{height:number}` | `ERR_VALIDATION_001` | 主进程按当前显示器 `workArea-24` 钳制 |
| W-5 | `widget:setVisible` | `visible:boolean` 必填 | `{visible:boolean}` | `ERR_VALIDATION_001` | 仅本次运行有效（D7） |
| W-6 | `widget:toggleVisible` | 无 | `{visible:boolean}` | — | 供未来快捷入口；本期菜单用 `setVisible` |
| W-7 | `widget:openMain` | 无 | `{opened:true}` | `ERR_INTERNAL_001` | 内部 `showMainWindow()` |
| R-1 | `todo:list`（复用） | `{filter:'open'}` / `{filter:'day', date:'YYYY-MM-DD'}` | `TodoDTO[]` | 既有 | 两次并发，见 6.3.2 |
| R-2 | `todo:create`（复用） | `{content:string, todoDate?:string}` | `TodoDTO` | 既有 | 组件不传 `todoDate` |
| R-3 | `todo:update`（复用） | `{id:string, content:string}` | `TodoDTO` | 既有 | 组件不提供改日期入口 |
| R-4 | `todo:delete`（复用） | `{id:string}` | `{id, deleted:true}` | 既有 | 免确认 |
| R-5 | `todo:setStatus`（复用） | `{id:string, completed:boolean}` | `TodoDTO` | 既有 | — |
| R-6 | `settings:quit`（复用） | 无 | `{accepted:true}` | 既有 | 50ms 后退出 |
| E-1 | `todo:changed`（复用事件） | `{reason:'create'\|'update'\|'delete'\|'status', todoId?:string}` | — | — | 主进程广播到所有窗口，含组件 |

> 入参校验统一落 `src/main/ipc/validate.ts` 新增 `validateWidgetOpacity` / `validateWidgetResizeWidth` / `validateWidgetContentHeight` / `validateSetVisible`，复用 `asObject/requireBoolean` 风格（现状第 5 条）。

---

## 7. 数据流图

```mermaid
sequenceDiagram
    autonumber
    participant OS as Windows
    participant Main as 主进程
    participant WS as WidgetStateService
    participant DB as SQLite(app_setting/todo)
    participant W as 组件渲染层
    participant M as 主窗口渲染层

    OS->>Main: 启动（含 --autostart）
    Main->>DB: openDatabase/migrate/seed
    Main->>WS: new WidgetStateService(settingRepo)
    Main->>Main: createMainWindow()
    Main->>WS: getBounds()/getOpacity()
    alt 无记录或坏数据
        WS-->>Main: 默认(右下角, 92%)
    else 有记录
        WS-->>Main: {x,y,width} / opacity
    end
    Main->>Main: createWidgetWindow() + resolveVisibleBounds()
    Main->>W: load widget.html
    W->>Main: widget:getState
    Main-->>W: {visible,opacity,bounds,maxHeight,...}
    W->>W: 应用 CSS --widget-bg
    par 首次拉取
        W->>Main: todo:list {filter:'open'}
        Main->>DB: listAll('open')
        DB-->>Main: open[]
        W->>Main: todo:list {filter:'day', date:today}
        Main->>DB: listByDate(today)
        DB-->>Main: day[]
    end
    W->>W: 派生三组并渲染
    W->>Main: widget:setContentHeight(measured)
    Main->>Main: clamp(workArea-24) + setBounds
```

**新增/编辑/删除/完成与跨窗同步：**

```mermaid
sequenceDiagram
    autonumber
    participant W as 组件渲染层
    participant Main as TodoService
    participant DB as SQLite
    participant Bus as eventBus
    participant M as 主窗口渲染层

    W->>Main: todo:create {content}
    alt 内容为空/超长
        Main-->>W: {ok:false,error:{code:'ERR_VALIDATION_001/002'}}
        W->>W: 原地提示，保留输入
    else 合法
        Main->>DB: insert(todo, todo_date=今天)
        Main->>Bus: todo:changed {reason:'create'}
        Bus-->>W: todo:changed
        Bus-->>M: todo:changed
        W->>W: 防抖 100ms 后重载
        M->>M: 防抖 100ms 后重载
    end
```

**显隐切换与托盘同步：**

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户
    participant T as 托盘
    participant Main as 主进程
    participant W as 组件窗口

    U->>T: 点击"显示待办组件"复选项
    T->>Main: setWidgetVisible(checked)
    alt checked=true
        Main->>W: show()+focus
    else checked=false
        Main->>W: hide()
    end
    Main->>T: refreshMenu() 重建勾选态
```

---

## 8. 异常处理与兜底策略

| 场景 | 主进程处理 | 渲染层表现 | 兜底 |
|---|---|---|---|
| `widget.bounds` JSON 损坏/字段非法 | `getBounds` 返回 null，记 warn | 无感 | 用默认右下角位置 |
| 上次显示器断开 | `resolveVisibleBounds` 钳入主屏 `workArea` | 无感（首次 getState 返回生效值） | 保证窗口可见 |
| 写入 `app_setting` 失败（IO） | 抛 `ERR_IO_001`，状态仍留内存 | Toast"系统操作失败，请重试" | 本次会话仍可调，下次启动回默认 |
| `setBounds` 抛异常 | 捕获记日志，返回当前实际 bounds | 无感 | 高度/宽度停在上次合法值 |
| 内容测量抖动 | 与当前高度差 <2px 时不下发 | 无感 | 避免 resize 回环（R3） |
| `todo:list` 失败 | 既有错误信封 | 错误态 + 重试按钮 | 不误显示空态 |
| `todo:update/delete` 目标不存在 | `ERR_NOT_FOUND_001` | Toast + 重载列表 | 列表回到真实状态 |
| SQLite busy | `ERR_DB_002` | Toast 提示稍后重试 | busy_timeout=3000 已尽力 |
| 透明窗口不可用（DWM 关闭） | 无特殊处理 | 背景仍为 rgba，DWM 关闭时呈不透明 | 见 R1，验收时真机确认 |
| 组件窗口被意外销毁 | getWidgetWindow 返回 null | — | 托盘"显示待办组件"触发重建（`createWidgetWindow` 幂等） |
| 应用退出 | `isQuitting()=true` | — | 组件随 `app.quit()` 关闭，不阻止退出 |

---

## 9. 数据库表 DDL 草案

- **结论：不涉及新增/修改表、字段、索引**。待办数据复用 `todo` 表（[schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts#L2-L19)）；窗口状态复用 `app_setting` 键值（`widget.bounds`、`widget.opacity`），`schema_version` 保持 `1`，无迁移脚本。
- 键值写入样例（非 DDL，仅数据契约）：
  - `widget.bounds` = `{"x":1520,"y":820,"width":320}`
  - `widget.opacity` = `"92"`

---

## 10. Risks / Trade-offs

| # | 风险 | 影响 | Mitigation |
|---|---|---|---|
| R1 | Windows 透明窗口不支持原生 resize/阴影，且关闭 DWM 时透明失效 | 视觉与拖拽体验不符预期 | D4 自定义宽度手柄；R1 验收项：Windows 10/11 真机验证透明与拖拽；不依赖原生阴影，用 CSS 边框+外发光模拟 |
| R2 | `backdrop-filter` + 透明窗口的 GPU 开销 | 低配机器卡顿/闪烁 | 模糊半径限 20px；提供降级：不透明度较低时保留纯色底；验收含滚动流畅性检查 |
| R3 | 高度自适应与内容重排形成 resize 回环 | 窗口抖动、CPU 占用 | 差值 <2px 不下发；`ResizeObserver` 只观察列表容器；主进程 setBounds 后忽略同值 |
| R4 | 多显示器 DPI 缩放下坐标偏差 | 恢复位置越界 | 全部使用 Electron DIP 坐标（`getBounds`/`workArea` 同为 DIP）；`resolveVisibleBounds` 以显示器 workArea 校验 |
| R5 | `moved/resized` 高频写库 | IO 抖动 | 300ms 防抖；只写 3 个字段的 JSON |
| R6 | 用户隐藏组件后忘记恢复 | 以为功能消失 | 托盘复选项"显示待办组件"常驻可见；D7 重启后自动恢复显示 |
| R7 | 二次入口增加构建复杂度（多 HTML 入口） | 构建配置遗漏导致组件白屏 | electron-vite renderer 增加 `widget` input；tasks 增加打包后路径校验任务 |

---

## 11. 可复用接口清单

### 主进程复用

| 能力 | 符号 | 位置 | 组件用法 |
|---|---|---|---|
| 键值读写 | `SettingRepository.get/set` | [settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts#L28-L36) | 窗口状态持久化 |
| 待办增删改查 | `TodoService.create/updateContent/setStatus/delete/list` | [todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L29-L90) | 组件全部写操作与查询 |
| 待办查询 | `TodoRepository.listAll/listByDate` | [todoRepository.ts](file:///d:/utils/周报便签/src/main/repositories/todoRepository.ts#L63-L79) | 分组数据来源 |
| 广播 | `createEventBus(): BroadcastFn` | [eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts#L4-L17) | 多窗口同步 |
| 显示主窗口 | `showMainWindow()` | [mainWindow.ts](file:///d:/utils/周报便签/src/main/windows/mainWindow.ts#L50-L57) | 菜单"打开主窗口" |
| 退出判定 | `isQuitting()/setQuitting()` | [lifecycle.ts](file:///d:/utils/周报便签/src/main/windows/lifecycle.ts#L1-L9) | 窗口关闭策略 |
| IPC 注册与信封 | `handle()`, `ok/fail` | [handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts#L1-L18)、[error.ts](file:///d:/utils/周报便签/src/main/ipc/error.ts#L1-L41) | 新通道注册 |
| 入参校验风格 | `asObject/requireString/requireBoolean` 等私有工具 | [validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts#L14-L43) | 新增校验器复用同风格（需在原文件内新增导出函数） |
| 日志 | `logger` | [logger.ts](file:///d:/utils/周报便签/src/main/utils/logger.ts) | 状态读写失败记录 |
| 托盘 | `createTray(deps)` | [tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts#L9-L48) | 扩展显隐项 |

### 渲染层复用

| 能力 | 符号 | 位置 | 组件用法 |
|---|---|---|---|
| IPC 调用封装 | `invoke` / `api` | [api/desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts#L15-L55) | 组件调用（可复用 `api.listTodos/createTodo/...`） |
| 错误上报 | `reportError` | 同上 | 失败 Toast |
| 事件订阅 | `subscribe('todo:changed', ...)` | 同上 | 实时同步 |
| 日期工具 | `todayLocal/formatLocalDate/isValidDateString` | [dateWeek.ts](file:///d:/utils/周报便签/src/shared/dateWeek.ts) | 分组日期口径 |
| 折叠/防抖模式 | `useTodos` 的 `scheduleReload` 模式 | [useTodos.ts](file:///d:/utils/周报便签/src/renderer/stores/useTodos.ts#L128-L160) | 组件重载防抖 |
| 图标 | 现有 `IconSprite`/内联 SVG 图标集 | [IconSprite.vue](file:///d:/utils/周报便签/src/renderer/components/IconSprite.vue)、原型内联 symbols | 复用原型 SVG symbol 集 |
| 视觉 token | `src/renderer/styles/base.css` | [base.css](file:///d:/utils/周报便签/src/renderer/styles/base.css) | 颜色/字号变量 |

---

## 12. 已澄清项

| # | 问题 | 结论 | 来源 |
|---|---|---|---|
| 1 | 组件窗口层级 | 普通窗口，可被覆盖，不置顶 | proposal #1 / DC-1 |
| 2 | 与主窗口生命周期 | 独立小窗，关主窗仍驻留，托盘退出才结束 | proposal #2 / DC-2 |
| 3 | 显隐方式 | 自启即显示 + 托盘菜单 + 右键菜单 | proposal #3 / DC-3 |
| 4 | 默认展示内容 | 今日未完成 + 全部历史未完成 + 今日已完成折叠 | proposal #4 / DC-4 |
| 5 | "历史未完成"范围 | 全部早于今天的未完成，无时间窗 | proposal #5 |
| 6 | 编辑保存/删除 | 回车/失焦保存、ESC 取消；删除免确认 | proposal #6 / DC-4 |
| 7 | 新增所属日期 | 组件仅记当天 | proposal #7 / D2 |
| 8 | 窗口位置与尺寸 | 持久化恢复；宽度可调、高度自适应 | proposal #8 / D3/D4 |
| 9 | 视觉与透明度 | 无边框圆角卡，不透明度可调 | proposal #9 / D5 |
| 10 | 菜单入口 | 显隐/透明度/打开主窗口/退出统一在右键菜单 | proposal #10 / DC-9 |
| 11 | 新增入口形态（specs 冲突） | 以新原型为准：＋生成空白行 → 回车创建 | 用户确认 2026-12-10 / D6 |
| 12 | 隐藏持久化（specs 冲突） | 仅本次运行有效，重启恒显示 | 用户确认 2026-12-10 / D7 |
| 13 | 新增 IPC 命名与错误码 | 采用 `widget:*` + 既有错误码体系，见第 6.4 章 | 设计阶段确定 / 本文 |

---

## 13. 待确认项

| # | 问题 | 影响 | 建议确认人/确认方式 |
|---|---|---|---|
| 1 | 透明窗口 + 自定义宽度手柄在目标 Windows 版本的实际拖拽手感与透明表现 | 若不达预期，需改为"非透明窗口 + 固定圆角内衬"方案 | 开发完成后 Windows 10/11 真机验收（R1） |
| 2 | 原型 CSS 中残留 `.widget-composer/.widget-input`（常驻输入框）样式未被最新 `widget.html` 使用 | 不影响实现，仅原型整洁度 | 原型维护者清理（不阻塞本设计） |
| 3 | 组件内 Toast 宿主：现有 `ToastHost.vue` 是否可独立挂载（依赖全局样式/定位） | 影响组件反馈实现方式 | 实现时读取 `ToastHost.vue`/`toast.ts` 确认；若耦合则组件内自建轻量 Toast |
| 4 | 组件隐藏后是否需要在主窗口/设置页提供"显示组件"辅助入口 | 仅体验补充，非 specs 要求 | 产品确认（当前不做，仅托盘） |

> 说明：第 1 项为真机验证型待确认，不阻塞设计定稿与编码启动；第 2–4 项均不改变本文接口契约。

---

## 14. specs 覆盖核对（Requirement → 承接设计）

| Requirement | 承接章节/决策 |
|---|---|
| 组件常驻桌面与窗口形态 | 6.1.1、D1、D10、D11 |
| 组件内新增当天待办 | 6.3.2、6.3.3、D2、D6 |
| 组件内行内编辑待办 | 6.3.2、6.3.3、D2 |
| 组件内完成状态切换 | 6.3.2、6.3.3、D2、6.3.4（折叠区） |
| 组件内删除待办 | 6.3.3、D2 |
| 组件内容分组与排序 | 6.3.2、D2 |
| 组件与主窗口数据实时同步 | 6.1（eventBus）、6.3.2、D2、E-1 |
| 组件窗口状态持久化 | 6.1.2、D3、D4 |
| 组件右键菜单 | 6.3.3、D8、D9 |
| 组件显隐控制 | 6.1.1、6.1.4、D7、D9 |
| 本地数据与离线可用 | 全链路复用本地 SQLite/IPC；C-10 无网络通道 |

> specs 覆盖：11 条 Requirement 全部有承接设计；两处交互/持久化偏离已按 D6/D7 显式记录并经用户确认（无静默覆盖）。
