# 系统设计 — 桌面组件宠物浮标收起态（desktop-widget-pet）

> 档位：Full ｜ design-mode：direct
> 变更：`desktop-widget-pet`（在既有桌面组件上新增"宠物浮标收起态"的增量增强）
> 上游：`proposal.md` + `specs/desktop-widget-pet/spec.md`（需求分身产出，非代拟）
> 关联前序：`desktop-widget`（桌面组件本体，已实现并归档为代码基线）
> 代码证据基线：2026-12-11 对 `weekly-report-notes` 仓库实读（Electron 主进程 / preload / Vue 渲染层 / IPC / 托盘 / SQLite）
> 契约：Full 档，接口契约见同目录 [contracts.md](file:///d:/utils/周报便签/openspec/changes/desktop-widget-pet/contracts.md)

---

## 1. Context

### 1.1 背景

桌面组件目前仅"完整卡片"一种形态，最小尺寸仍约 260×220，且自启即整卡展开，无法满足"像桌面宠物般极轻量贴边常驻、随手瞄一眼"的诉求（proposal §Why / AS-IS）。本次在既有组件之上新增"宠物浮标"收起态：一颗仅含 `todo` 字样与状态圆点的极小浮标，可与完整卡片双向切换（proposal §What Changes）。

### 1.2 当前状态（代码证据）

| # | 现状 | 证据 |
|---|------|------|
| 1 | 组件窗口由 `WidgetWindowController` 单例创建：无边框、透明、`skipTaskbar`、非置顶（除非 `pinned`），位置 `x/y`、宽度 `width`、不透明度 `opacity`、显隐 `visible`、置顶 `pinned` 持久化在 `app_setting` 键 `widget_state`；`minWidth=260`、`minHeight=220`、`resizable=true` | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L17-L70) |
| 2 | 窗口 `move`/`resize` 事件把 `x/y`/`width` 写回 `state` 并 `persist()`；`minimize`/`hide` 事件在非退出且 `visible` 时自动恢复显示（Win+D 保持可见） | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L103-L130) |
| 3 | 可见性变化经 `onVisibilityChange` 回调同步托盘菜单勾选态；`show/hide` 只改 `visible` 并 `showInactive()/hide()`，不销毁窗口 | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L133-L164) |
| 4 | 启动时 `widgetWindow.restoreOnStartup()` 按上次 `visible` 恢复组件（不抢焦点） | [index.ts](file:///d:/utils/周报便签/src/main/index.ts#L238-L240)、[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L204-L207) |
| 5 | 全局快捷键（默认 `CommandOrControl+Alt+W`，配置键 `widget_shortcut`）回调当前为 `widgetWindow.show(true)`——"显示并置前" | [index.ts](file:///d:/utils/周报便签/src/main/index.ts#L166-L187) |
| 6 | 托盘菜单"显示桌面组件"为 checkbox，`checked=getWidgetVisible()`，`click→toggleWidget(checked)` = `show(true)/hide()` | [tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts#L28-L42)、[index.ts](file:///d:/utils/周报便签/src/main/index.ts#L216-L226) |
| 7 | IPC 采用"通道白名单 + 统一信封 + 入参校验器"：`IPC_CHANNELS` 白名单、`handle(channel, validate, fn)`、`ok/fail` 统一 `Envelope`；preload 只暴露白名单 `invoke` 与白名单事件 `on/off` | [types.ts](file:///d:/utils/周报便签/src/shared/types.ts#L140-L196)、[handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts)、[preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts#L12-L38) |
| 8 | 组件 IPC 现有三通道：`widget:getState` / `widget:setState`（数值+visible+pinned）/ `widget:openMain` | [channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts#L11-L18)、[validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts#L146-L174) |
| 9 | 广播 `createEventBus()` 遍历 `BrowserWindow.getAllWindows()` 逐窗 `webContents.send`；事件白名单 `APP_EVENTS=['todo:changed','summary:changed']` | [eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts#L5-L17)、[types.ts](file:///d:/utils/周报便签/src/shared/types.ts#L195-L197) |
| 10 | 待办写操作经 `TodoService`，写后 `broadcast('todo:changed')`；查询 `todo:list {filter:'open'}` 返回全部未完成，`{filter:'all'}` 返回全部 | [todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L24-L90) |
| 11 | 渲染层组件入口独立：`widget.html` → `widget.ts` 挂载 `WidgetApp.vue`（完整卡片），`widget.ts` 仅 `createApp(WidgetApp)` | [widget.html](file:///d:/utils/周报便签/src/renderer/widget.html)、[widget.ts](file:///d:/utils/周报便签/src/renderer/widget.ts)、[WidgetApp.vue](file:///d:/utils/周报便签/src/renderer/WidgetApp.vue#L1-L23) |
| 12 | 卡片数据层：`api.listTodos({filter:'all'})` + `subscribe('todo:changed', reload)`；不透明度/置顶经 `api.setWidgetState` | [WidgetApp.vue](file:///d:/utils/周报便签/src/renderer/WidgetApp.vue#L236-L290)、[desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts#L52-L76) |
| 13 | 构建多入口已含 `widget`：`electron.vite.config.ts` renderer input 含 `index/reminder/widget` | [electron.vite.config.ts](file:///d:/utils/周报便签/electron.vite.config.ts#L23-L32) |
| 14 | 错误码体系 `ERROR_CODES`（VALIDATION_001/002、NOT_FOUND_001 等） | [errors.ts](file:///d:/utils/周报便签/src/shared/errors.ts#L1-L10) |

### 1.3 约束与来源

| 约束 | 内容 | 来源 |
|------|------|------|
| C-1 | 浮标极小、无边框、不占任务栏、不置顶、可被其他窗口覆盖 | specs "宠物浮标收起态形态" |
| C-2 | 浮标仅含 `todo` 字样 + 一颗状态圆点，无溢出裁切 | specs 同上 |
| C-3 | 圆点=是否存在未完成待办，有则亮、无则灰/隐，随数据变化实时同步 | specs "状态小圆点" |
| C-4 | 双向切换：点浮标展开、卡片内"收起"按钮收回、全局快捷键来回切换 | specs "浮标与卡片双向切换" |
| C-5 | 切换期间待办数据/完成状态/分组与切换前一致，不丢失不重置 | specs 同 Requirement 末 Scenario |
| C-6 | 浮标可拖动、位置持久化、重启恢复；多显示器尽量回原屏、不可达回主屏可见区 | specs "宠物态拖动与位置持久化" |
| C-7 | 启动/自启默认浮标态 | proposal §What Changes；待确认 2=恒定宠物态 |
| C-8 | 托盘显隐保持当前形态；关主窗口浮标驻留、托盘退出消失 | specs "形态与显隐、数据同源一致性" |
| C-9 | 浮标与卡片共用同一份本地待办数据；运行期零网络请求 | specs 同上末 Scenario |
| C-10 | 不改动待办数据模型、提醒、周汇总、主窗口、托盘其余行为 | proposal §Impact |
| C-11 | 版本锁定：Electron ^45.6.2、Vue ^3.5.47、vue-router ^4.6.5、better-sqlite3 ^13.2.0（沿用 desktop-widget C-12 取证） | [package.json](file:///d:/utils/周报便签/package.json) |
| C-12 | 渲染层 CSP `default-src 'self'; script-src 'self'`，浮标页不得引入外链资源 | [widget.html](file:///d:/utils/周报便签/src/renderer/widget.html#L6-L9) |

---

## 2. Goals / Non-Goals

### Goals

- G1 新增"宠物浮标"形态：固定极小尺寸、无边框、不占任务栏、非置顶，内容仅 `todo` + 状态圆点（C-1/C-2），复用同一组件窗口。
- G2 状态圆点按"是否存在未完成待办"点亮/置灰，并随 `todo:changed` 实时同步（C-3）。
- G3 浮标↔卡片三种切换入口（点浮标、卡片"收起"按钮、全局快捷键）行为一致，切换不重建数据（C-4/C-5）。
- G4 浮标位置独立持久化并跨重启恢复；多显示器不可达回退（C-6）。
- G5 启动/自启默认浮标态；托盘显隐保持当前形态；关主窗口浮标驻留、退出消失（C-7/C-8）。
- G6 复用既有 todo IPC 与 `todo:changed` 广播派生圆点，零新增数据表、零网络（C-9/C-10）。

### Non-Goals

- 不新增数据表 / 字段 / 迁移；组件形态与圆点均为派生配置或既有数据（proposal §Impact）。
- 不引入网络、账号、云同步（C-9）。
- 不改动提醒时点、周汇总规则、主窗口页面、托盘其余菜单项语义（C-10）。
- 浮标不做置顶、不做任务栏缩略图、不做独立透明度调节（pet 沿用无背景卡片，不设 opacity 滑块）；不做多日期补记、回收站/撤销。
- 不重做完整卡片（`WidgetApp.vue`）既有交互，仅在卡片头部新增一个"收起"按钮。

---

## 3. Decisions

### D1 · 单窗口内切换"浮标/卡片"两形态，而非双窗口

- **决策**：复用唯一 `WidgetWindowController` / 唯一 `BrowserWindow`，通过 `form: 'pet' | 'card'` 驱动"窗口尺寸切换 + 渲染根切换"。浮标态 `setBounds` 到 `PET_SIZE` 正方形并 `setResizable(false)+setMinimumSize(PET,PET)`；卡片态恢复 `resizable(true)+setMinimumSize(260,220)` 并 `setBounds` 回卡片 bounds。
- **理由**：specs 强调"切换期间数据一致、不丢失不重置"（C-5）与"显隐保持形态"（C-8）。单窗口天然共享一份渲染进程状态与数据订阅；显隐标志 `visible`、托盘同步回调、Win+D 恢复逻辑均复用现状第 2/3/6 条，改动面最小。双窗口会产生两套可见性语义、两套 Win+D 恢复与托盘勾选同步，风控成本更高。
- **替代方案**：① 双 `BrowserWindow`（pet 窗 + 既有卡片窗，互斥显隐）——可见性/托盘/Win+D 语义需双份维护，且"current form"仍要单一真源，收益为隔离但成本更高；② `BrowserView/WebContentsView` 嵌入——无法脱离主窗口独立常驻，违背桌面宠物形态。均拒绝。
- **证据**：现状第 1/2/3/4/6/13 条。
- **实现义务**：D1 → 窗口尺寸/约束切换逻辑 + 渲染根按 form 分派（见 §6）。

### D2 · `form` 纳入窗口状态，运行期内存态；启动恒为浮标态（不持久化形态）

- **决策**：`WidgetStateDTO` 增加 `form: 'pet' | 'card'`；`form` 仅在主进程内存维护，**不写入** `widget_state` 持久化键。应用每次启动（含自启）`form` 恒为 `'pet'`。托盘显隐/跨 restart 时"当前形态"仅本次会话有效。
- **理由**：proposal 待确认 2 已确认"启动/自启恒定宠物态"（C-7）。将形态持久化会导致"上次展开后下次启动直接整卡"，与 C-7 冲突；不持久化可避免"用户忘记导致长期看不到浮标"。同时"显隐保持形态"（C-8）只在会话内需要，内存态足够。
- **替代方案**：① 将 `form` 写入 `widget_state` 持久化——违反 C-7；② 用 `visible` 语义承载形态——混淆可见性与形态两概念，`widget_state` 已有 `visible`，拒绝。
- **证据**：现状第 1 条 `widget_state` 结构；proposal 待确认 2、验收标准 1。
- **实现义务**：D2 → `WidgetStateDTO.form` 字段 + 主进程内存 `form` + 启动初始化为 `'pet'`；`persist()` 不落 `form`。

### D3 · 圆点状态复用 `todo:list {filter:'open'}` + `todo:changed` 派生，不新增数据/通道

- **决策**：浮标渲染层调用既有 `todo:list {filter:'open'}`，`length > 0` 即点亮圆点；订阅既有 `todo:changed` 重算，无需手动刷新。
- **理由**：`todo:list {filter:'open'}` 精确返回全部未完成（现状第 10 条），一次查询即可判定"是否存在未完成"；`todo:changed` 由 `createEventBus` 广播到所有窗口（现状第 9 条），主窗口/提醒小窗的任何增删改都会触发浮标重算。新增"计数接口"仅省一次本地查询，却要扩 shared types、preload 白名单、service、repository 四层，违背"零新增能力"倾向。
- **替代方案**：① 新增 `todo:countOpen` 通道——契约面扩大，收益微小；② 主进程直接把"未完成数量"塞进 `widget:form-changed` 事件——事件与形态语义耦合，且数量变化无法保证事件必发。均拒绝。
- **证据**：现状第 9/10 条、[desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts#L52-L55)。
- **实现义务**：D3 → `PetView.vue` 的 `hasOpen` 派生与 `todo:changed` 订阅。

### D4 · 浮标位置独立持久化 + form 感知的 move/resize 保护，避免污染卡片宽高

- **决策**：新增持久化键 `widget_pet_state`（JSON `{x,y}`，仅原点，尺寸固定 `PET_SIZE`）。`move` 事件按当前 `form` 分流：`pet` 写 `widget_pet_state`，`card` 沿用现逻辑写 `widget_state.x/y`。`resize` 事件仅在 `card` 态且非"形态切换中"时持久化 `width`；形态切换过程用 `switching` 守卫（切换前 `switching=true`、`setBounds` 完成后置回）屏蔽误持久化。
- **理由**：浮标与卡片位置互不相同，必须分槽存储（C-6）。若不设 `switching` 守卫，进入 pet 时 `setBounds(PET_SIZE)` 触发的 `resize` 会把卡片 `width` 覆写为 `PET_SIZE`（现状第 2 条 resize 无条件持久化 width），造成"展开后卡片变极窄"的回归。卡片 `height` 沿用现状（不持久化），切换进出卡片时用内存快照 `cardBounds` 恢复，避免新增 schema。
- **替代方案**：① 浮标也塞进 `widget_state` 用 `petX/petY` 字段——可，但与 `form` 无关位置混在同一键仍需守卫，且破坏既有 `WidgetStateDTO` 语义清晰度；改用独立键更内聚。② 每次 `setBounds` 前 `removeAllListeners('resize')`——易误删既有监听，脆弱。均拒绝。
- **证据**：现状第 1/2 条。
- **实现义务**：D4 → `widget_pet_state` 读写 + `switching` 守卫 + `cardBounds` 内存快照 + form 感知 move/resize。

### D5 · 浮标拖动用手动指针拖拽（位移阈值区分点击展开），不用 `app-region: drag`

- **决策**：浮标 `mousedown` 记录起点并进入拖拽；`mousemove` 累计位移超阈值（如 4px）后调用 `widget:setState {x,y}` 移动窗口；`mouseup` 时若位移未超阈值 → 视为单击 → 触发展开卡片。
- **理由**：`-webkit-app-region: drag` 会吞掉点击事件，无法在同一元素上区分"单击展开"与"拖拽移动"（C-4 + C-6 并存）。手动拖拽可在渲染层精确区分两者；位置仍落到主进程 `setState`，保持"主进程独占窗口控制"（现状第 5/7 条）。
- **替代方案**：① `app-region: drag` + 双击展开——违反 C-4"单击展开"；② 拖拽区与点击区分离（拖拽条 + 点击按钮）——浮标面积极小（约 56px），分离后可用面积过小。均拒绝。
- **证据**：现状第 5/7 条（窗口控制权在主进程）；C-4/C-6。
- **实现义务**：D5 → `PetView.vue` 指针事件状态机（down/move/up + 阈值 + 调 `widget:setState`）。

### D6 · 全局快捷键语义升级为"切换形态"，复用既有配置与注册流程

- **决策**：将快捷键回调由 `widgetWindow.show(true)` 改为 `widgetWindow.toggleForm()`：若当前隐藏则先按 `form` 显示并 focus；若可见则 `pet→card` 或 `card→pet`。复用既有 `widget_shortcut` 配置键、`applyWidgetShortcut` 注册/注销与失败告警逻辑，不新增设置项。
- **理由**：proposal 要求"复用并升级为切换形态语义"（C-4）。`applyWidgetShortcut` 已封装注册/注销/失败返回（现状第 5 条），仅替换回调体即可，设置页 `setWidgetShortcut` 契约不变。
- **替代方案**：新增独立"切换形态"快捷键设置项——无需求依据，且与"复用既有快捷键"口径冲突，拒绝。
- **证据**：现状第 5 条、[settings.ts](file:///d:/utils/周报便签/src/main/ipc/channels/settings.ts)。
- **实现义务**：D6 → 快捷键回调改 `toggleForm()`；`applyWidgetShortcut` 结构不变。

### D7 · 新增 `widget:setForm` IPC 与 `widget:form-changed` 主→渲染事件

- **决策**：新增通道 `widget:setForm`（入参 `{form}`，出参 `WidgetStateDTO`）供渲染层"点浮标展开/卡片收起"驱动形态切换；新增应用事件 `widget:form-changed`（payload `{form}`）由主进程在形态真正切换后广播，渲染根据此切视图。全局快捷键在主进程直调 `controller.toggleForm()`，同样触发该事件。
- **理由**：形态切换有窗口尺寸/约束/持久化守卫等副作用，属"窗口管理"职责，必须经主进程（现状第 5/7 条），故需一个明确的切换通道而非复用数值型 `widget:setState`。主→渲染事件保证"无论由谁发起（快捷键或渲染点击），渲染根都以主进程最终 `form` 为准"单一真源（C-5）。事件沿用既有广播机制（现状第 9 条），零新基础设施。
- **替代方案**：① 复用 `widget:setState` 塞入 `form` 字段——数值 patch 与形态切换副作用耦合，校验器与语义都不清晰；② 渲染层本地切 form 不通知主进程——窗口尺寸无人改，形态与窗口错位。均拒绝。
- **证据**：现状第 7/8/9 条。
- **实现义务**：D7 → `IPC_CHANNELS`/`IpcContract` 增 `widget:setForm`；`APP_EVENTS` 增 `widget:form-changed`；`channels/widget.ts`、`preload`、`validate.ts`、`eventBus` 调用点、渲染根订阅。

### D8 · 浮标窗口属性固定、非置顶；进入浮标时关闭 resize 并收紧最小尺寸

- **决策**：浮标态窗口固定 `PET_SIZE`（约 56×56，最终像素值见待确认项 PU-1），`alwaysOnTop=false`（清除 pinned 置顶），`resizable=false`、`setMinimumSize(PET,PET)`、`setMaximumSize(PET,PET)`；卡片态恢复 `resizable=true`、`setMinimumSize(260,220)` 并解除最大尺寸限制。`transparent/skipTaskbar/frame:false` 沿用创建时配置。
- **理由**：C-1 要求不占任务栏、不置顶、可被覆盖——`skipTaskbar` 已在创建配置（现状第 1 条），浮标额外强制 `alwaysOnTop=false`；固定尺寸防止用户在浮标态拖拽改变形状。`setMinimumSize/setMaximumSize` 是 Electron 动态调整约束的标准手段。
- **替代方案**：浮标可缩放——违背"极小固定小豆豆"形态，拒绝。
- **证据**：现状第 1 条窗口创建参数、`pinned` 逻辑。
- **实现义务**：D8 → `setForm` 内窗口属性切换 + 切回卡片恢复置顶状态（按 `state.pinned`）。

### D9 · 浮标多显示器恢复与回退

- **决策**：浮标位置恢复时，用 `screen.getAllDisplays()` 校验 `{x,y}` 是否落在任一显示器 `workArea` 内；落在则用原值，否则回退主屏 `workArea` 内一个可见默认点（贴右上，尺寸内缩）。
- **理由**：C-6 要求"尽量回原显示器，不可达回主屏可见区"。沿用 `widgetWindow.ts` 现有的 `screen` 使用方式（现状第 1 条 `loadState` 默认点计算），仅对 pet 坐标做可见性校验。
- **替代方案**：直接钳制到主屏——丢失多屏恢复能力，拒绝。
- **证据**：现状第 1 条 `loadState()`。
- **实现义务**：D9 → `resolvePetPosition()` 可见性校验 + 回退。

### D10 · 托盘显隐保持形态；启动恢复浮标态

- **决策**：`show()/hide()` 逻辑不变，仅确保 `show()` 依据当前 `form` 呈现（pet 尺寸或卡片尺寸）。`restoreOnStartup()` 改为启动时恒 `form='pet'` 并 `show(false)`（不抢焦点）。托盘 checkbox 仍绑定 `getState().visible`，形态信息无需进托盘。
- **理由**：C-8 要求显隐保持形态、启动浮标态。显隐仍是单一 `visible` 布尔（现状第 3/6 条），形态由 `form` 独立承载，二者正交，改动仅"show 按 form 摆尺寸"。
- **替代方案**：托盘菜单再区分"显示浮标/显示卡片"——无需求，违反"显示组件即当前形态"，拒绝。
- **证据**：现状第 3/4/6 条。
- **实现义务**：D10 → `show()` form 感知 + `restoreOnStartup()` 恒 pet。

---

## 4. 后端中心归属决策

**N/A（附理由）**：本变更为单机单仓库（`project-profile.yaml` 仅一个 `fullstack` 仓库 `weekly-report-notes`，`center_types=[BSV]` 为本地业务与数据服务，无 PSV/其他中心），不存在跨中心数据归属与调用链问题。圆点所需数据完全复用既有 `TodoService.list({filter:'open'})`（现状第 10 条），组件不引入第二写入口、不新增 DAO，故无"实施 center 选择"决策。`project-profile.yaml` 无 `architecture.backend_layers`，原后端分层模板不适用。

---

## 5. 同步/异步处理决策

- **处理模式：全同步**。形态切换（窗口尺寸/约束调整）、圆点查询（`todo:list`）、位置持久化均为单机本地同步或"IPC → SQLite 单项读写 → 返回"，无跨系统补偿、无长流程。
- **失败边界**：若 `widget:setForm` 触发 `setBounds` 失败（窗口销毁中），主进程记录告警并保持原 `form` 不变（不广播事件），渲染层维持现状；位置持久化失败不影响当前显示（仅下次重启回到默认点）。

---

## 6. 详细设计 — 前端设计

> 技术栈：Vue ^3.5.47（Electron 渲染层），源码根 `src/renderer/`；组件页独立入口 `widget.html`（现状第 11/13 条），CSP 见 C-12。

### 6.1 渲染结构（渲染根分派）

- 新增 `src/renderer/WidgetRoot.vue`，`widget.ts` 改挂载 `WidgetRoot`（现状第 11 条）。
- `WidgetRoot` 持有 `form` 与 `hasOpen` 状态；`form==='pet'` 渲染新增 `PetView.vue`，否则渲染既有 `WidgetApp.vue`（卡片保持原样）。
- `WidgetRoot` `onMounted`：`api.getWidgetState()` 取初始 `form`；`subscribe('widget:form-changed', ({form}) => form.value = form)`。
- 卡片新增"收起"按钮：位于 `WidgetApp.vue` 头部操作区（`widget-add`/`widget-pin` 附近），点击 `api.setForm('pet')`。
- 切换入口统一：点浮标 → `api.setForm('card')`；卡片"收起" → `api.setForm('pet')`；快捷键 → 主进程直调（D6）。

### 6.2 PetView 组件设计

- **展示**：单颗小方/圆豆，内含 `todo` 文字 + 右下状态圆点。圆点 `hasOpen ? active : idle`，`idle` 置灰或隐藏（二选一，见 PU-2）。
- **数据**：`onMounted` → `reload()` 调 `api.listTodos({filter:'open'})` 设 `hasOpen = list.length>0`；`subscribe('todo:changed', reload)`（D3）。
- **交互状态机（D5）**：
  - `pointerdown`：记录 `startX/startY`、`moved=false`，`setPointerCapture`。
  - `pointermove`：累计位移 `>4px` 置 `moved=true`，`api.setWidgetState({x: screenX - offsetX, y: screenY - offsetY})`（用屏幕坐标）。
  - `pointerup`：若 `!moved` → `api.setForm('card')`；释放 capture。
- **样式**：固定 `PET_SIZE` 容器，`background: rgba(255,255,255,.9)` 或主题色，无滚动条、无溢出（C-2）。
- **伪代码**：

```
state: hasOpen=false, dragging=false, moved=false, start={x,y}
reload: list<-api.listTodos({filter:'open'}); hasOpen = list.length>0
onDown(e): dragging=true; moved=false; start={e.screenX,e.screenY}
onMove(e): if !dragging return
           if |e.screenX-start.x|+|e.screenY-start.y| > 4: moved=true
           if moved: api.setWidgetState({ x:e.screenX-PET/2, y:e.screenY-PET/2 })
onUp():    dragging=false; if !moved: api.setForm('card')
onMounted: reload(); subscribe('todo:changed', reload)
```

### 6.3 窗口形态切换（主进程）

`WidgetWindowController.setForm(form)`：

1. `switching=true`。
2. `card→pet`：先缓存当前 `win.getBounds()` 到 `cardBounds`；`setResizable(false)`、`setMinimumSize(PET,PET)`、`setMaximumSize(PET,PET)`、`setAlwaysOnTop(false)`；`setBounds({pet) 位置, PET, PET})`。
3. `pet→card`：解除最大尺寸、`setMinimumSize(260,220)`、`setResizable(true)`；`setBounds(cardBounds ?? {x:state.x,y:state.y,width:state.width,height:DEFAULT_HEIGHT})`；`setAlwaysOnTop(state.pinned, state.pinned?'screen-saver':'normal')`。
4. `this.state.form = form`；`switching=false`；`persist()`（不落 form）；`broadcast('widget:form-changed',{form})`；`showInactive()`。
5. `toggleForm()`：隐藏→按当前 form 显示+focus；可见→pet↔card。

### 6.4 交互与数据一致性

- 形态切换不改动任何 todo 写操作；卡片数据层（`WidgetApp` 的 `items/reload`）保持不重建——因 `WidgetRoot` 对 `WidgetApp` 用 `v-show` 或保留实例（而非 `v-if` 卸载）以确保"切换不重置"（C-5）。**设计选择：用 `v-show` 保留卡片实例**，避免展开时重新拉取导致的短暂空态。

---

## 7. Risks / Trade-offs

| # | 风险 | 缓解 |
|---|------|------|
| R1 | 进浮标时 `setBounds(PET_SIZE)` 触发 `resize` 监听把卡片 `width` 覆写为 PET | `switching` 守卫 + `resize` 仅在 `card` 且非 switching 时持久化（D4）；单测覆盖切换后 `widget_state.width` 不变。 |
| R2 | 单窗口尺寸在"透明无边框"下切换可能出现白屏/闪烁 | 切换用 `showInactive()`、保留渲染实例（`v-show`）、切换前后不销毁窗口（D1/D10）；手工验证清单覆盖。 |
| R3 | 浮标非置顶时被其他窗口覆盖后用户找不到 | 属 specs 明确期望（C-1 可被覆盖）；托盘"显示组件"与快捷键可唤回当前形态；不额外置顶。 |
| R4 | 手动拖拽过程中频繁 `setState` 写库 | 渲染层移动节流（如 `requestAnimationFrame` 或 16ms 节流），仅在 `pointerup` 时确保最终位置落库；避免高频 IPC。 |
| R5 | 圆点实时性依赖 `todo:changed` 广播，若某写路径漏发则不更新 | 全部 todo 写操作统一经 `TodoService` 且均 `broadcast('todo:changed')`（现状第 10 条），已覆盖；refine 阶段核对广播完整性。 |
| R6 | 多显示器断开后坐标越界导致浮标不可见 | `resolvePetPosition()` 可见性校验回退主屏（D9），单测覆盖"越界坐标→主屏可见点"。 |

---

## 8. 已澄清项

| # | 原待确认（proposal） | 结论 | 依据 |
|---|---------------------|------|------|
| 1 | 浮标/卡片共用同一窗口还是双窗口（待确认 6） | 共用单一 `BrowserWindow`，切尺寸 + 渲染根分派 | D1 |
| 2 | 浮标尺寸/圆点样式/收起按钮位置（待确认 5） | 尺寸 `PET_SIZE` 见 PU-1；圆点样式/收起按钮位置在设计约束内细化，不阻塞实现 | D8/§6 |
| 3 | 启动/自启默认形态（待确认 2） | 恒宠物态，`form` 不持久化 | D2 |
| 4 | `todo` 字样 + 小圆点含义（待确认 3） | `todo` 文字 + 状态圆点（有未完成点亮/无则灰隐） | D3/§6.2 |

---

## 9. 可复用接口清单

| 层 | 方法/通道 | 归属 | 用途 | 调用阶段 |
|----|----------|------|------|----------|
| IPC | `todo:list {filter:'open'}` | [todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L80-L90) | 圆点：是否有未完成 | 浮标挂载/`todo:changed` |
| 事件 | `todo:changed` | [eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts) | 浮标圆点实时重算 | 订阅 |
| IPC | `widget:getState` | [channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts#L12) | 取初始 `form`/`visible` | 渲染根挂载 |
| IPC | `widget:setState` | [channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts#L13) | 浮标拖拽写 `x/y` | 拖动中 |
| 窗口 | `show/hide/applyState/restoreOnStartup` | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) | 显隐/位置/恢复 | 主进程 |
| 快捷键 | `applyWidgetShortcut` + `widget_shortcut` | [index.ts](file:///d:/utils/周报便签/src/main/index.ts#L166-L187) | 注册/注销快捷键 | 启动/设置页 |
| 托盘 | `createTray` + `refreshWidgetVisibility` | [tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts) | 显隐勾选态 | 显隐变化 |
| 设置 | `SettingRepository.get/set` | [settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts#L31-L42) | 位置持久化 | 拖动/切换 |

---

## 10. 数据流图

```mermaid
sequenceDiagram
  autonumber
  participant U as 用户
  participant Pet as 浮标渲染(PetView)
  participant Card as 卡片渲染(WidgetApp)
  participant Main as 主进程(WidgetWindowController)
  participant Bus as EventBus
  participant DB as SQLite(TodoService)

  Note over Pet,Main: 圆点实时同步
  Pet->>Main: todo:list {filter:'open'}
  Main->>DB: listAll('open')
  DB-->>Pet: TodoDTO[]
  Pet-->>Pet: hasOpen = length>0

  Note over U,Main: 点击浮标展开
  U->>Pet: 单击(未超拖拽阈值)
  Pet->>Main: widget:setForm {form:'card'}
  Main->>Main: 恢复卡片bounds/约束, form=card
  Main->>Bus: widget:form-changed {form:'card'}
  Bus-->>Card: 切到卡片视图(保留实例)

  Note over U,Main: 卡片"收起"
  U->>Card: 点"收起"
  Card->>Main: widget:setForm {form:'pet'}
  Main->>Main: 缓存cardBounds, 设PET尺寸, form=pet
  Main->>Bus: widget:form-changed {form:'pet'}
  Bus-->>Pet: 切到浮标视图

  Note over U,Main: 全局快捷键切换
  U->>Main: Ctrl/Cmd+Alt+W
  Main->>Main: toggleForm() 内部切换
  Main->>Bus: widget:form-changed {form}
  Bus-->>Pet: 或
  Bus-->>Card: 或

  Note over Pet,DB: 待办变更→圆点更新
  DB->>Bus: todo:changed
  Bus-->>Pet: reload → hasOpen
```

---

## 11. 异常处理与兜底策略

| 场景 | 后端（主进程）处理 | 前端表现 |
|------|-------------------|----------|
| `widget:setForm` 时窗口已销毁/`setBounds` 失败 | 捕获异常，保持原 `form`，不广播事件，`logger.warn` | 界面维持原形态，不报错弹窗 |
| `todo:list` 查询失败（浮标圆点） | 返回 `Envelope` 失败（既有错误码） | 浮标圆点维持上次状态或默认置灰，不阻塞展开 |
| 浮标位置持久化写失败 | `persist()` 捕获失败仅 `logger.warn`，不影响当前显示 | 当前不感知，下次重启回默认点 |
| `widget_pet_state` 为坏 JSON/越界坐标 | `loadState` 容错回落默认点；越界经 `resolvePetPosition` 回主屏 | 浮标出现在主屏可见区 |
| 快捷键注册失败 | 沿用既有 `applyWidgetShortcut` 返回 false + 告警 | 设置页保存时如实返回 `registered:false` |
| 卡片高度恢复无快照 | 用 `DEFAULT_HEIGHT` 兜底 | 卡片以默认高度展开 |

---

## 12. 待确认项

| # | 待确认内容 | 影响 | 处理建议 | 置信度 |
|---|-----------|------|----------|--------|
| PU-1 | 浮标具体像素尺寸（`PET_SIZE`） | 影响 §6.2/§6.3 常量 | 建议 56×56（含圆点与 `todo` 文字）；实现期可微调，不改变架构 | 中 |
| PU-2 | 圆点"无未完成"时置灰还是隐藏 | 影响 §6.2 样式分支 | specs 允许二选一；建议**置灰**（保留占位、避免浮标尺寸抖动） | 中 |
| PU-3 | "收起"按钮图标/位置 | 影响卡片头部布局 | 建议复用 `chevron-down`/`minus` 图标置于头部操作区首位；沿用 `AppIcon` | 中 |

> 以上为不改变 specs/方案/任务拆分的可延后项；实现时按建议缺省值，refine 阶段可微调。
