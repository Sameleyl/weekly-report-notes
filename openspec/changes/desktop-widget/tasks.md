# 实现任务 — 桌面待办组件（desktop-widget）

> 档位：Standard ｜ design-mode：direct
> 设计依据：[design.md](file:///d:/utils/周报便签/openspec/changes/desktop-widget/design.md)（唯一权威输入）
> 需求基准：`proposal.md` + `specs/desktop-widget/spec.md`
> 实施仓库：`weekly-report-notes[frontend]`（Electron + Vue 单仓 fullstack；本次无后端中心、无 DDL）
> 任务编号约定：`T{Phase}.{序号}`；每个任务以 `Trace:` 反溯 design 决策（D-*）或设计章节

---

## Design Trace Matrix（原子追踪项）

| trace_id | design 来源 | 原子项 | action | 承接任务 |
|---|---|---|---|---|
| D-IPC-W1 | design §6.2/§6.4 W-1 | 通道 `widget:getState` | add | T2.3 |
| D-IPC-W2 | design §6.2/§6.4 W-2 | 通道 `widget:setOpacity` | add | T2.3 |
| D-IPC-W3 | design §6.2/§6.4 W-3 | 通道 `widget:resizeWidth` | add | T2.3 |
| D-IPC-W4 | design §6.2/§6.4 W-4 | 通道 `widget:setContentHeight` | add | T2.3 |
| D-IPC-W5 | design §6.2/§6.4 W-5 | 通道 `widget:setVisible` | add | T2.3 |
| D-IPC-W6 | design §6.2/§6.4 W-6 | 通道 `widget:toggleVisible` | add | T2.3 |
| D-IPC-W7 | design §6.2/§6.4 W-7 | 通道 `widget:openMain` | add | T2.3 |
| D-IPC-V1 | design §6.4 校验器 | 入参校验器 `validateWidgetOpacity/ResizeWidth/ContentHeight/SetVisible` | add | T2.2 |
| D-IPC-REUSE | design §6.4 R-1~R-6、§11 | 复用 `todo:*` 与 `settings:quit` 通道 | reuse-verify | T2.1 |
| D-EVT-1 | design D2/§6.2 | 复用 `todo:changed` 广播事件 | reuse-verify | T2.1 |
| D-WIN-1 | design §6.1.1 | `createWidgetWindow()` 与窗口参数（无边框/透明/不置顶/不占任务栏） | add | T1.1 |
| D-WIN-2 | design §6.1.1、D10/D11 | `showWidgetWindow/hideWidgetWindow/toggleWidgetWindow/isWidgetVisible` + close 拦截 | add | T1.1 |
| D-WIN-3 | design §6.1.1、D4 | `setBounds` 应用高度/宽度 + `moved/resized` 防抖持久化 | add | T1.1 |
| D-WS-1 | design §6.1.2、D3 | `WidgetStateService.getBounds/saveBounds` | add | T1.2 |
| D-WS-2 | design §6.1.2、D5 | `WidgetStateService.getOpacity/setOpacity` | add | T1.2 |
| D-WS-3 | design §6.1.2、R4 | `resolveVisibleBounds/getMaxHeight` 多显示器回退与屏高钳制 | add | T1.2 |
| D-TRAY-1 | design §6.1.4、D9 | 托盘"显示待办组件"复选项 + 菜单重建 | modify | T1.4 |
| D-BOOT-1 | design §6.1.5 | `index.ts` 装配组件窗口/状态服务/通道/托盘依赖 | modify | T2.4 |
| D-FE-1 | design §6.3.1、D1 | 独立渲染入口 `widget.html` + electron-vite 多入口 | add | T3.1 |
| D-FE-2 | design §6.3.1 | 组件入口 `widget/main.ts` + 样式引入 | add | T3.1 |
| D-FE-3 | design §6.3.4 | `WidgetApp.vue` 卡片结构/分组/折叠按钮 | add | T3.3 |
| D-FE-4 | design §6.3.3 | `WidgetTodoRow.vue` 勾选/点击编辑/悬停操作/日期标签 | add | T3.4 |
| D-FE-5 | design D6、§6.3.3 | 「＋」→ 空白行 → 回车创建（specs 偏离已确认） | add | T3.5 |
| D-FE-6 | design §6.3.3、C-4 | 行内编辑：回车/失焦保存、ESC 取消、空文本不保存 | add | T3.4 |
| D-FE-7 | design §6.3.2/§6.3.4 | 完成切换与"今日已完成"折叠区 | add | T3.3 |
| D-FE-8 | design §6.3.3 | 免确认删除 | add | T3.4 |
| D-FE-9 | design §6.3.3、D5 | 右键菜单（显隐/透明度滑块/打开主窗口/退出）与透明度实时生效 | add | T3.6 |
| D-FE-10 | design D8、§6.3.3 | 打开主窗口 `widget:openMain`、退出复用 `settings:quit` | add | T3.6 |
| D-FE-11 | design §6.3.1、D4 | 内容高度测量与 `widget:setContentHeight` 防抖 | add | T3.7 |
| D-FE-12 | design §6.3.4、D4 | 宽度拖拽手柄与 `widget:resizeWidth` | add | T3.7 |
| D-FE-13 | design §6.3.4、C-8 | 标题栏拖动区域（`-webkit-app-region`）与按钮 no-drag | add | T3.3 |
| D-FE-14 | design §6.3.5、§8 | 加载/空/错误态与重试、Toast 错误提示 | add | T3.2 |
| D-FE-15 | design §6.3.2、D2 | `useWidgetTodos` 双查询分组、CRUD 包装、`todo:changed` 防抖同步 | add | T3.2 |
| D-STYLE-1 | design §6.3.4、C-8/C-12 | `widget.css` 按原型 token 落地（透明卡/圆角/骨架/菜单/滚动） | add | T3.8 |
| D-TEST-1 | design §6.1.2 | `WidgetStateService` 单元测试（坏 JSON/钳制/回退） | test | T5.1 |
| D-TEST-2 | design §6.4 D-IPC-V1 | 新校验器与通道委托的单元测试 | test | T5.2 |
| D-TEST-3 | config.yaml tasks 规则（前端改动需 E2E 用例清单） | E2E 用例清单落盘 | test | T5.3 |
| D-TEST-4 | design §8、R1/R3/R4 | 人工验收清单（真机透明/拖拽/多显示器/滚动） | test | T5.4 |
| D-CONFIG-1 | design §6.3.1、R7 | 构建与打包验证（多入口产物、typecheck） | config | T4.1 |
| D-DECISION-1 | design D6 | 新增入口偏离 specs（以原型为准） | modify | T3.5 |
| D-DECISION-2 | design D7 | 隐藏状态不持久化（重启恒显示） | reuse-verify | T1.1（验收含此断言） |
| D-DECISION-3 | design §13 待确认 1 | 透明窗口真机拖拽/透明表现待验证 | deferred | T5.4（仅验证，不实现替代方案） |

> 正向覆盖：上表所有 `action != none` 项均被至少一个任务覆盖。反向：本文件所有任务均带 `Trace:`，无来源任务为零。`D-DECISION-3` 为待确认项，仅生成验证任务，不写确定性实现。

---

## Phase 1 · 主进程窗口与状态服务

> 范围：新增组件 `BrowserWindow` 生命周期、窗口状态持久化与多显示器钳制。无 DDL、无 Repository 新增。

### T1.1 组件窗口模块

- 操作类型：新增
- Trace: D-WIN-1、D-WIN-2、D-WIN-3、D-DECISION-2
- 涉及文件：`src/main/windows/widgetWindow.ts`（新增）
- 实现要求：
  1. 实现 `createWidgetWindow(state: WidgetStateService): BrowserWindow`：模块级单例；已存在且未销毁直接复用；`BrowserWindow` 参数严格按 design §6.1.1 表（`frame:false`、`transparent:true`、`backgroundColor:'#00000000'`、`resizable:false`、`skipTaskbar:true`、`alwaysOnTop:false`、`maximizable/minimizable/fullscreenable:false`、`show:false`、`webPreferences` 复用 `preloadPath()` 同款配置）。
  2. 位置初始化：`state.getBounds()` → `state.resolveVisibleBounds(...)`；无记录用默认右下角（`workArea.x + workArea.width - width - 24`，`workArea.y + workArea.height - height - 24`）。
  3. 加载：dev 用 `${ELECTRON_RENDERER_URL}/widget.html`，prod 用 `loadFile(path.join(__dirname,'../renderer/widget.html'))`。
  4. `ready-to-show`：非退出态直接 `show()`（D7：启动恒显示，不读任何隐藏持久化）。
  5. `close`：`isQuitting()` 为假 → `preventDefault()+hide()`；`closed` → 置空引用。
  6. `moved`/`resized`：300ms 防抖调 `state.saveBounds(win.getBounds())`（仅 x/y/width）。
  7. 导出 `getWidgetWindow/showWidgetWindow/hideWidgetWindow/toggleWidgetWindow/isWidgetVisible`；`toggle` 返回切换后的可见态。
- 复用标注：`→ 复用已有接口：isQuitting()（src/main/windows/lifecycle.ts）`；preload 路径模式参照 `mainWindow.ts::preloadPath()`。
- 验收标准：
  - 启动后组件窗口出现且无边框、透明背景、任务栏无条目；
  - Alt+F4 / 程序化 `close()` 后窗口仅隐藏，进程与主窗口不受影响；
  - 移动/改宽后 300ms 内 `app_setting.widget.bounds` 更新；
  - 无 `widget.hidden` 类持久化写入（D7 断言）；
  - 重启应用组件必显示。

### T1.2 窗口状态服务

- 操作类型：新增
- Trace: D-WS-1、D-WS-2、D-WS-3
- 涉及文件：`src/main/services/widgetStateService.ts`（新增）
- 实现要求：
  1. `getBounds()`：读 `widget.bounds`，JSON 解析失败/字段非数字 → `logger.warn` 并返回 `null`；
  2. `saveBounds(bounds)`：宽度钳制 `[280,520]`，非法值丢弃不写；
  3. `getOpacity()`：缺失/非法 → `92`；`setOpacity(opacity)` 钳制 `[40,100]` 后写入并返回生效值；
  4. `resolveVisibleBounds(bounds, displays, primary)`：`screen.getDisplayMatching` 命中即原样返回；否则将左上角钳入主屏 `workArea` 可见区（保证完整可见）；
  5. `getMaxHeight(display)`：`display.workArea.height - 24`，下限 120；
  6. 常量导出：`DEFAULT_OPACITY=92`、`DEFAULT_WIDTH=320`、`MIN_WIDTH=280`、`MAX_WIDTH=520`、`MIN_HEIGHT=120`。
- 复用标注：`→ 复用已有接口：SettingRepository.get()/set()（src/main/repositories/settingRepository.ts）`。
- 验收标准：
  - 坏 JSON / 缺键 / 越界值均回落默认且不抛异常；
  - 写入值可在下次读取原样取回（宽度经钳制）；
  - 断开的显示器坐标被钳入主屏 workArea，窗口完整可见。

---

## Phase 2 · 共享契约 / IPC / 托盘 / 启动装配

> 范围：`shared/types.ts` 契约扩展、IPC 通道、校验器、托盘显隐项、`index.ts` 装配。无表结构变更。

### T2.1 复用能力验证（不新增数据接口）

- 操作类型：验证
- Trace: D-IPC-REUSE、D-EVT-1
- 涉及文件：`src/shared/types.ts`、`src/main/services/todoService.ts`、`src/main/ipc/channels/todo.ts`、`src/main/system/eventBus.ts`
- 实现要求：
  1. 验证 `todo:list` 支持 `{filter:'open'}` 与 `{filter:'day', date}` 并返回 `TodoDTO[]`；
  2. 验证 `todo:create` 不传 `todoDate` 时默认当天；
  3. 验证 `todo:changed` 由 `eventBus` 广播到所有窗口；
  4. 若验证不通过，停止并回到 design 修订，不擅自新增数据通道。
- 复用标注：`→ 复用已有接口：TodoService.create/updateContent/setStatus/delete/list()`、`createEventBus()`。
- 验收标准：四项验证结论逐条记录在实现说明中，全部通过方可继续 T3.2。

### T2.2 入参校验器

- 操作类型：新增
- Trace: D-IPC-V1
- 涉及文件：`src/main/ipc/validate.ts`（修改，追加导出函数）
- 实现要求：
  1. `validateWidgetOpacity`：`opacity` 为整数且 40–100，否则 `ERR_VALIDATION_001`；
  2. `validateWidgetResizeWidth`：`width` 为有限正数（主进程再钳制），否则 `ERR_VALIDATION_001`；
  3. `validateWidgetContentHeight`：`height` 为有限正数，否则 `ERR_VALIDATION_001`；
  4. `validateWidgetSetVisible`：`visible` 必须为布尔（复用现有 `requireBoolean` 风格）；
  5. 全部复用文件内既有 `asObject/requireBoolean` 私有工具，不新增第三方依赖。
- 复用标注：`→ 复用已有接口：asObject()/requireBoolean()（同文件私有工具）`。
- 验收标准：非法类型、越界值、缺失字段均返回 `ERR_VALIDATION_001`；合法值原样返回。

### T2.3 IPC 通道与共享契约

- 操作类型：新增
- Trace: D-IPC-W1、D-IPC-W2、D-IPC-W3、D-IPC-W4、D-IPC-W5、D-IPC-W6、D-IPC-W7
- 涉及文件：`src/shared/types.ts`（修改）、`src/main/ipc/channels/widget.ts`（新增）、`src/main/ipc/register.ts`（修改）
- 实现要求：
  1. `shared/types.ts` 追加 `WidgetBoundsDTO`、`WidgetStateDTO` 与 7 个 `widget:*` 契约（入参/出参见 design §6.2），并同步追加到 `IPC_CHANNELS` 白名单；
  2. `channels/widget.ts` 定义 `WidgetChannelDeps`（design §6.1.3）并用 `handle()` 注册 7 个通道；通道层只做校验 + 委托，不含业务逻辑；
  3. `register.ts` 的 `IpcDependencies` 增加 `widget: WidgetChannelDeps` 并调用 `registerWidgetChannels(deps.widget)`；
  4. `widget:getState` 返回 `visible/opacity/bounds/minWidth/maxWidth/maxHeight`（`maxHeight` 取组件所在显示器）；
  5. preload 不改（白名单自动生效）。
- 复用标注：`→ 复用已有接口：handle()（src/main/ipc/handle.ts）`；`→ 复用已有接口：ok/fail 信封（src/main/ipc/error.ts）`。
- 验收标准：
  - `typecheck` 通过；
  - 7 个通道在渲染层可调用且返回 `Envelope` 结构；
  - 越界/非法入参返回 `ERR_VALIDATION_001`；
  - 未列入白名单的通道仍被 preload 拒绝。

### T2.4 托盘显隐项与启动装配

- 操作类型：修改
- Trace: D-TRAY-1、D-BOOT-1
- 涉及文件：`src/main/system/tray.ts`、`src/main/index.ts`
- 实现要求：
  1. `TrayDeps` 增加 `getWidgetVisible(): boolean`、`setWidgetVisible(visible: boolean): void`；
  2. 菜单在"打开主窗口"后插入 `显示待办组件` 复选项（`checked=getWidgetVisible()`），点击调用 `setWidgetVisible(item.checked)`；
  3. 提取 `buildMenu()/refreshMenu()`，显隐变化后重建菜单刷新勾选态；既有菜单项与次序不变；
  4. `index.ts`：`init()` 中构造 `WidgetStateService(settingRepo)` → `createWidgetWindow(...)` → 传入 `registerIpc` 的 widget 依赖 → `createTray` 注入显隐依赖（`setWidgetVisible` 内部 show/hide 后调用 `refreshTray`）；
  5. 组件创建位置在 `createMainWindow()` 之后、`scheduler.start()` 之前，确保自启场景组件可见。
- 复用标注：`→ 复用已有接口：showMainWindow()、createTray()、registerIpc()`。
- 验收标准：
  - 托盘菜单出现"显示待办组件"且勾选态与窗口可见性一致；
  - 取消勾选后组件隐藏、主窗口与提醒不受影响；重新勾选回到原位置；
  - 开机自启（`--autostart`）时主窗口不显示而组件显示。

---

## Phase 3 · 渲染层组件

> 范围：新增独立 Vue 入口与组件，全部通过既有 preload IPC 访问数据。实施目录 `src/renderer/widget/`。

### T3.1 独立渲染入口与构建配置

- 操作类型：新增
- Trace: D-FE-1、D-FE-2、D-CONFIG-1
- 涉及文件：`src/renderer/widget.html`（新增）、`src/renderer/widget/main.ts`（新增）、`electron.vite.config.ts`（修改）
- 实现要求：
  1. `widget.html` 复制主窗 CSP（`default-src 'self'` 等），`<div id="app">` + `<script type="module" src="./widget/main.ts">`，无外链资源；
  2. `widget/main.ts`：`createApp(WidgetApp).mount('#app')`，引入 `../styles/base.css` 与 `./widget.css`；
  3. `electron.vite.config.ts` renderer `rollupOptions.input` 增加 `widget: resolve(__dirname, 'src/renderer/widget.html')`；
  4. 不引入 `vue-router`（组件页无路由）。
- 复用标注：`→ 复用已有资产：src/renderer/styles/base.css（视觉 token）`。
- 验收标准：
  - `npm run dev` 下组件窗口正确加载 `widget.html`；
  - `npm run build` 产物含 `out/renderer/widget.html` 与对应 JS/CSS；
  - 控制台无 CSP 违规报错。

### T3.2 组件数据组合与状态

- 操作类型：新增
- Trace: D-FE-15、D-FE-14、D-IPC-REUSE、D-EVT-1
- 涉及文件：`src/renderer/widget/useWidgetTodos.ts`（新增）
- 实现要求：
  1. `load()`：`todayLocal()` 取当天；并发 `api.listTodos({filter:'open'})` 与 `api.listTodos({filter:'day', date:today})`；
  2. 派生：`todayOpen`（day 中 open）、`todayDone`（day 中 done，按 `completedAt` 倒序）、`historyOpen`（open 中 `todoDate < today`，按 `todoDate` 升序、同日 `createdAt` 升序）；
  3. `create/update/remove/toggle` 包装既有 `api.*`；创建不传 `todoDate`；
  4. `onMounted` 订阅 `subscribe('todo:changed', scheduleReload)`（100ms 防抖），`onUnmounted` 清理；
  5. 失败置 `error` 文案；`ERR_NOT_FOUND_001` 触发重载。
- 复用标注：`→ 复用已有接口：api.listTodos/createTodo/updateTodo/deleteTodo/setTodoStatus()（src/renderer/api/desktop.ts）`；`→ 复用已有接口：subscribe()/reportError()；todayLocal()（src/shared/dateWeek.ts）`。
- 验收标准：
  - 三组数据条数与排序符合 specs "组件内容分组与排序"；
  - 主窗口新增/编辑/勾选后组件 100–300ms 内自动刷新；
  - 查询失败展示错误态而非空态。

### T3.3 组件主体布局与折叠区

- 操作类型：新增
- Trace: D-FE-3、D-FE-7、D-FE-13
- 涉及文件：`src/renderer/widget/WidgetApp.vue`（新增）
- 实现要求：
  1. 卡片结构：标题栏（绿点 + "今日待办" + 「＋」+「⋯」）+ 列表区（今日待办 / 历史未完成 / 今日已完成折叠）；
  2. 今日已完成默认 `collapsed=true`，按钮含计数与 `aria-expanded`，展开/收起切换；
  3. 标题栏设置 `-webkit-app-region: drag`，按钮与列表区 `no-drag`；
  4. 列表区 `overflow-y:auto`，供高度上限内部滚动；
  5. 挂载轻量 Toast 宿主（若 `ToastHost.vue` 可独立复用则复用，否则组件内自建，见 design §13 待确认 3）。
- 复用标注：`→ 复用已有接口：toast（src/renderer/api/toast.ts）`；图标复用原型 `<symbol>` 集。
- 验收标准：
  - 三种分组可见性与折叠默认态符合 specs；
  - 拖动标题栏可移动窗口，点击「＋」「⋯」与列表不触发拖动；
  - 已完成区展开后勾选可恢复未完成。

### T3.4 单条待办与行内编辑/删除

- 操作类型：新增
- Trace: D-FE-4、D-FE-6、D-FE-8
- 涉及文件：`src/renderer/widget/WidgetTodoRow.vue`（新增）
- 实现要求：
  1. 勾选框 → `toggle(todo)`；已完成文本置灰 + 删除线；
  2. 点击文本或铅笔 → 行内输入框（全选），回车/失焦保存（trim 非空才保存），ESC 取消；空文本保持原文并退出编辑；
  3. 悬停显示编辑/删除按钮，删除点击即调 `remove(id)` + 成功 Toast，无二次确认；
  4. 日期标签：今日显示"今天"（已完成显示完成时间）、历史显示 `MM/DD · 周X`；
  5. `maxlength=500`。
- 复用标注：`→ 复用已有接口：useWidgetTodos 的 update/remove/toggle（T3.2）`。
- 验收标准：
  - 回车/失焦/ESC 三种结束方式行为与 specs 一致；
  - 删除后组件与主窗口列表同步消失；
  - 空文本不会触发 IPC 调用。

### T3.5 新增待办入口（按新原型，specs 偏离 D6）

- 操作类型：新增
- Trace: D-FE-5、D-DECISION-1
- 涉及文件：`src/renderer/widget/WidgetApp.vue`（修改，`adding` 状态与空白行）
- 实现要求：
  1. 点击标题栏「＋」→ `adding=true`，在"今日待办"分组顶部渲染空白输入行并聚焦；
  2. 回车：非空 → `create(content)` 后收起空白行；空白 → 收起不创建；
  3. ESC → 收起不创建；空白行失焦按删除草稿处理（不创建）；
  4. 空态下点击「＋」应直接进入可输入状态。
- 复用标注：`→ 复用已有接口：useWidgetTodos.create()（T3.2）`。
- 验收标准：
  - 与最新原型 `widget.js::startAdd/commitDraft` 行为一致；
  - 创建的待办 `todoDate=当天`、`status=open`，立即出现在今日分组；
  - 空白回车不产生任何数据写入（可查库断言）。

### T3.6 右键菜单与窗口操作入口

- 操作类型：新增
- Trace: D-FE-9、D-FE-10
- 涉及文件：`src/renderer/widget/WidgetContextMenu.vue`（新增）、`src/renderer/widget/WidgetApp.vue`（修改，右键与菜单挂载）
- 实现要求：
  1. 右键空白区/卡片弹出菜单，按坐标钳制在窗口内；点击空白或 ESC 关闭；
  2. 菜单项：`隐藏组件`（→ `widget:setVisible{visible:false}`）、透明度滑块（40–100 step 2，输入时改 CSS `--widget-bg` alpha，200ms 防抖调 `widget:setOpacity`）、`打开主窗口`（→ `widget:openMain`）、`退出应用`（→ `api.quitApp()` 即 `settings:quit`）；
  3. 组件界面内不出现"打开主窗口"按钮（D/C-9 断言）；
  4. 挂载时 `widget:getState` 初始化透明度与窗口尺寸约束值。
- 复用标注：`→ 复用已有接口：api.quitApp()（settings:quit）`。
- 验收标准：
  - 菜单四项功能均生效；透明度实时反映到背景且重启后恢复；
  - 菜单不越出窗口边界；
  - 组件 DOM 中不存在打开主窗口的常驻按钮。

### T3.7 自适应高度与宽度拖拽

- 操作类型：新增
- Trace: D-FE-11、D-FE-12
- 涉及文件：`src/renderer/widget/useAutoHeight.ts`（新增）、`src/renderer/widget/WidgetApp.vue`（修改，拖拽手柄）
- 实现要求：
  1. `ResizeObserver` 观察卡片内容容器，读取 `scrollHeight` + 固定外边距作为目标高度，32ms 防抖调 `widget:setContentHeight`；与上次下发值差 <2px 不下发；
  2. 右下角 10×10 拖拽手柄（`cursor:nwse-resize`）：`mousedown` 记录 `screenX` 与起始宽度，`mousemove` 计算目标宽度调 `widget:resizeWidth`，`mouseup` 结束；拖拽期间禁用文本选中；
  3. 宽度以主进程返回值为准回写容器宽度。
- 复用标注：`→ 复用已有接口：widget:setContentHeight / widget:resizeWidth（T2.3）`。
- 验收标准：
  - 增删待办后窗口高度随内容变化，且不超过屏幕可用高度、超出部分列表内部滚动；
  - 宽度拖拽范围 280–520，松手后位置尺寸持久化；
  - 无高度抖动回环（连续 10 次增删后高度稳定）。

### T3.8 组件样式

- 操作类型：新增
- Trace: D-STYLE-1
- 涉及文件：`src/renderer/widget/widget.css`（新增）
- 实现要求：
  1. 按原型 `prototype.css` 的 `.widget-*` 规则落地卡片、标题栏、分组、行、折叠、菜单、骨架、空/错误态、滚动条；
  2. `--widget-bg` 由透明度动态设置，初始 92%；
  3. 圆角 16px、1px 半透明描边、`backdrop-filter: saturate(180%) blur(20px)`；
  4. 不含原型中未使用的 `.widget-composer/.widget-input` 常驻输入框样式。
- 复用标注：`→ 复用已有资产：styles/base.css 的颜色/字号/分隔线变量`。
- 验收标准：
  - 视觉与 `widget.html` 原型一致（颜色、圆角、间距、折叠箭头旋转）；
  - 窄至 280px 时文本不溢出（`overflow-wrap:anywhere`）。

---

## Phase 4 · 构建与静态验证

### T4.1 构建、类型与打包路径验证

- 操作类型：配置/验证
- Trace: D-CONFIG-1、R7
- 涉及文件：`package.json`（脚本使用）、`electron-builder.yml`（只读核对）
- 实现要求：
  1. 执行 `npm run typecheck`（`vue-tsc` + `tsc`）并清零错误；
  2. 执行 `npm run build`，核对 `out/renderer/widget.html` 存在且引用的 JS/CSS 正确；
  3. 核对打包配置是否包含 `out/renderer/widget.html`（若使用默认 asar 打包则无需改动，需实际确认）；
  4. 不新增依赖、不修改打包版本号。
- 验收标准：typecheck 与 build 均成功；产物路径可被 `loadFile` 命中；记录核对结果。

---

## Phase 5 · 测试与人工验证

### T5.1 `WidgetStateService` 单元测试

- 操作类型：测试
- Trace: D-TEST-1、D-WS-1、D-WS-2、D-WS-3
- 涉及文件：`.ai-sdd/artifacts/changes/desktop-widget/test-sources/weekly-report-notes/widgetStateService.test.ts`
- 实现要求：
  1. 用内存/桩 `SettingRepository`（`get/set` 记录）覆盖：缺键默认值、坏 JSON、宽度越界钳制、透明度越界钳制、断屏回退主屏；
  2. Mock 最小 `Display` 对象（`workArea`/`bounds`），不启动 Electron。
- 验收标准：`npx vitest run <该文件>` 全部通过；用例清单落盘 `.ai-sdd/artifacts/changes/desktop-widget/test-cases/weekly-report-notes/`。

### T5.2 校验器与通道委托单元测试

- 操作类型：测试
- Trace: D-TEST-2、D-IPC-V1
- 涉及文件：`.ai-sdd/artifacts/changes/desktop-widget/test-sources/weekly-report-notes/widgetValidate.test.ts`
- 实现要求：覆盖 4 个校验器的合法值、越界值、类型错误、缺失字段；验证错误码统一为 `ERR_VALIDATION_001`。
- 验收标准：`vitest` 通过；覆盖每个校验器的全部分支。

### T5.3 E2E 用例清单

- 操作类型：测试
- Trace: D-TEST-3
- 涉及文件：`.ai-sdd/artifacts/changes/desktop-widget/e2e/desktop-widget-e2e.md`
- 实现要求：按项目 E2E 清单字段（ID、用例名称、所属产品、所属模块、用例等级、用例类型、前提条件、用例步骤、预期结果、关联需求、自动化覆盖、是否 UI 用例、是否冒烟用例、创建/更新时间）编写，至少覆盖 specs 11 条 Requirement 的主流程与关键异常；默认不生成 Playwright 脚本。
- 验收标准：清单文件存在，字段齐全，需求追溯列覆盖全部 11 条 Requirement。

### T5.4 人工验收清单与真机验证

- 操作类型：测试
- Trace: D-TEST-4、D-DECISION-3、R1、R3、R4、R6
- 涉及文件：`.ai-sdd/artifacts/changes/desktop-widget/test-cases/weekly-report-notes/manual-verification.md`
- 实现要求：
  1. Windows 10/11 真机验证：透明卡与圆角表现、自定义宽度拖拽手感、标题栏拖动、无任务栏项、不置顶；
  2. 多显示器：移动到副屏 → 重启恢复；断开副屏 → 回主屏可见区；
  3. 高度自适应与内部滚动；连续增删 10 次无抖动；
  4. 关闭主窗口后组件驻留；托盘退出后组件消失；
  5. 隐藏后重启应用组件自动显示（D7）；
  6. 断网状态下全部操作可用。
- 验收标准：清单逐项勾选，异常项标注实际表现与截图；透明窗口不达预期时记录并回到 design 评审替代方案（不直接改实现）。

---

## 依赖关系

| 任务 | 依赖 |
|---|---|
| T1.1 | T1.2 |
| T2.3 | T2.2 |
| T2.4 | T1.1、T1.2、T2.3 |
| T3.1 | 无（可与 Phase 1 并行） |
| T3.2 | T2.3 |
| T3.3~T3.8 | T3.1、T3.2 |
| T4.1 | T3.8、T2.4 |
| T5.1、T5.2 | T1.2、T2.2 |
| T5.3、T5.4 | T4.1 |

---

## 自检摘要

- Design Trace Matrix：41 个原子项；`action != none` 项全覆盖；任务无来源项 0。
- 偏差处理：D6（新增入口）/D7（隐藏不持久化）两处 specs 偏离已在 design Decisions 显式记录并经用户确认；D-DECISION-3 仅生成真机验证任务，未生成替代实现。
- 未新增数据表/字段/Repository 方法；未新增 todo 数据通道；未引入依赖。
- 测试：单元测试（T5.1/T5.2）+ E2E 清单（T5.3）+ 人工验收（T5.4）；默认不生成自动化 E2E 脚本。
