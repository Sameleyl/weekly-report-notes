# Design — desktop-pet-subsystem

> 档位：Full ｜ design-mode：direct
> 状态：已生成（Step 1 产物，待 tasks/arch-risk 承接）
> 输入：`openspec/changes/desktop-pet-subsystem/proposal.md`、`specs/**`、`.ai-sdd/context/changes/desktop-pet-subsystem/*`、源码实测（`weekly-report-notes`）。
> 证据约定：`src/...:行号` 为实测代码证据；【待确认】= 无直接证据，置信度 ≤ 中，已列入末尾待确认项。

---

## 1. Context

### 1.1 背景

周报便签当前是 Electron + Vue 3 + SQLite 单机桌面待办应用，桌面入口为「浮标 / 卡片」双形态窗口。目标架构要求以「常驻桌面的待办宠物」为主界面，把 dsh-pet（`PC2005-cloud/dsh-pet`，代码 MIT / 素材禁商用 / 二创公开渠道需署名）的宠物运行时移植到本应用内，建立「宠物窗口宿主 / 宠物渲染运行时 / 宠物导演 / 宠物包资源」边界，替换旧宠物展示。

本 change 仅覆盖重构阶段 1-2：技术验证 + 宠物子系统落地（proposal.md §Why、§What Changes）。

### 1.2 当前状态（AS-IS，源码实测）

| # | 现状 | 证据 |
|---|------|------|
| 1 | 桌面窗口由 `WidgetWindowController` 承载，支持 `pet`/`card` 双形态；`pet` 形态为固定 56px 透明窗口（`PET_FORM_SIZE=56`），恒置顶 `screen-saver`，`card` 形态为可缩放半透明卡片 | `src/main/windows/widgetWindow.ts:9-12,65,165-208,244-271`；`src/shared/types.ts:56-59` |
| 2 | 宠物仅两种视觉：`resolvePetVisual(hasOpen)` → `active`/`idle`；`PetView.vue` 用 `createPetPointerTracker` 区分单击/拖拽，拖拽写回位置 | `src/shared/petView.ts:37-65,75-88`；`src/renderer/PetView.vue:25-72`；`src/renderer/components/PetMascot.vue` |
| 3 | 无透明区域点击穿透、无按像素命中、无甩抛/边缘反弹/跨屏漫游物理；位置仅由拖拽 `widget:setState({x,y})` 或窗口 `move` 事件写回 | `src/main/windows/widgetWindow.ts:198-208,338-395`；`src/shared/petView.ts:13-66` |
| 4 | 多显示器仅做位置回退（`resolvePetPosition`），无跨屏漫游与 DPI 适配；单窗口单实例，无多开 | `src/main/windows/widgetWindow.ts:42-57,155-159` |
| 5 | 持久化：`app_setting` 表 key-value，`widget_state` 存卡片态（x/y/width/opacity/visible/pinned），`widget_pet_state` 存浮标坐标；启动恒为 `pet` 形态 | `src/main/db/schema.ts:59-63`；`src/main/repositories/settingRepository.ts:44-48`；`src/main/windows/widgetWindow.ts:9-10,101-153,481-485` |
| 6 | 提醒：`SchedulerService.tick` 命中后回调 `notify(payload)`；组合根中 `notify = notifier.show(payload) + reminderWindow.open()`，弹出独立 `ReminderWindowController` 小窗 | `src/main/services/schedulerService.ts:51-76`；`src/main/index.ts:226-233`；`src/main/windows/reminderWindow.ts:17-56` |
| 7 | 托盘菜单含「打开提醒小窗」「显示桌面组件」「手动生成当周汇总」等；主窗口侧边栏含「提醒小窗」「桌面组件」入口 | `src/main/system/tray.ts:22-56`；`src/renderer/components/AppLayout.vue:35-41` |
| 8 | 全局快捷键 `WidgetShortcutManager` 复用 `widget_shortcut` 配置，触发 `widgetWindow.toggleForm()`（隐藏→唤出卡片、pet↔card） | `src/main/system/widgetShortcut.ts:5,16-20,61-100`；`src/main/index.ts:137-155` |
| 9 | IPC 统一经 `IpcContract`/`IPC_CHANNELS` 白名单 + `handle()` 信封；preload 暴露 `desktop.invoke/on/off` | `src/shared/types.ts:118-239`；`src/main/ipc/handle.ts:1-18`；`src/preload/index.ts:12-40` |
| 10 | 渲染层三个 HTML 入口：`index.html`、`reminder.html`、`widget.html`；卡片/浮标由 `WidgetRoot.vue` 按 `form` 切换 `PetView`/`WidgetApp` | `electron.vite.config.ts:19-28`；`src/renderer/WidgetRoot.vue:1-35` |
| 11 | 设置页已有「数据与版本」组（数据位置、当前版本），无独立「关于页」，无 dsh-pet 署名 | `src/renderer/pages/SettingsPage.vue:166-191`；`src/renderer/router.ts:9-20` |
| 12 | 打包：`electron-builder.yml` 打包 `out/**`、`resources/**`、`package.json`；渲染层构建产物随 `out/renderer` 进单包 | `electron-builder.yml:13-20` |

### 1.3 约束与来源

| 约束 | 来源 |
|---|---|
| 单 Electron 应用、单主进程、多窗口；内部 IPC；禁止 localhost HTTP / DSH 宿主 / Cordis / Web overlay / 第二 Electron 进程 | AGENTS.md 架构总纲；design-constraints D-02；design-conventions §7-B.1 |
| 宠物子系统四边界：窗口宿主 / 渲染运行时 / 宠物导演 / 宠物包资源，业务层不依赖宠物、宠物运行时不得访问业务库/计算提醒规则 | AGENTS.md；design-conventions §7-B.2/7-B.3 |
| 业务数据 SQLite 为唯一真源；宠物状态独立、可丢失重建、存 `app_setting` 新 key，旧配置一次性迁移后清理 | proposal §数据与接口；D-07 |
| 不新增宠物状态/模型/动画，复用 dsh-pet 现有状态与动画，最多开发气泡文字 | proposal 待确认项 #7；D-15 |
| 提醒触发优先级最高（覆盖 AGENTS.md 原优先级），不再弹提醒小窗 | D-14；C-07 |
| 左键单击 = 勾选待办（弹出清单后勾选）；右键菜单隐藏/退出可用、其余占位；隐藏恢复 = 托盘 + 全局快捷键 | C-04、D-10、D-11、D-12 + 本轮设计确认（T-10/T-5/T-6/T-12） |
| 多开：最多 3 只、右键新增入口 | 本轮设计确认（T-6） |
| 不设动画性能阈值；离线可用、单包分发 | D-17；proposal |
| 本次范围仅阶段 1-2；阶段 3-5 另立 change | D-01 |

---

## 2. Goals / Non-Goals

**Goals（技术层细化）**
1. 新增 Pet Subsystem 模块（主进程宿主 + 导演 + 渲染运行时 + 宠物包资源），以现有 Electron 主进程/多窗口与内部 IPC 承载，不引入任何外部进程或本机 HTTP。
2. 桌面常驻透明置顶宠物窗口：透明区点击穿透、按宠物实体命中；拖拽、甩抛、边缘反弹、跨屏漫游、多显示/DPI；多开（默认 1，上限 3）；显隐与恢复（托盘 + 全局快捷键）；位置/状态持久化与容错。
3. 宠物渲染运行时：内置 dsh-pet 默认鱼宠物包（`config.json` + 动画素材），动画链播放与结束衔接，多宠物包切换机制（本期仅内置一套），包损坏回退默认。
4. 宠物导演：业务信号 ↔ 宠物表现/用户意图的唯一翻译层；接入最小业务信号（存在未完成待办、今日待办数量、新增/完成反馈、提醒触发、最早逾期待办）；状态优先级/互斥/冷却骨架；提醒最高优先级。
5. 气泡系统：四项文案；有待办时常驻或偶尔弹出；全部完成展示庆祝动作；提醒气泡最高优先级且不被覆盖。
6. 旧链路下线与迁移：移除旧浮标形态、`PetView`/`PetMascot`/`petView` 指针状态机与 `ReminderWindow`；桌面卡片窗口保留；旧配置迁移后清理；关于页署名与许可说明。

**Non-Goals（不在本设计范围）**
1. 阶段 3-5：完整完成进度/周汇总/休眠映射、快捷待办面板、右键业务菜单真实对接、旧卡片下线与清理收敛。
2. 不新增宠物状态、不开发宠物模型与新动画素材（dsh-pet 默认包除外）。
3. 不改动待办/提醒规则/周汇总/节假日的业务规则与数据结构（不新增 todo 字段；不改提醒规则计算逻辑）。
4. 不引入账号体系、云同步、跨设备、遥测。
5. 不设动画性能验收阈值。
6. 不重构既有提醒规则编辑能力（设置页 `ReminderRulesSection` 保留）。

---

## 3. Decisions

> 决策 ID `D1..D12` 为本设计技术决策；设计约束表中已有 D-01..D18 为上游约束，不混用。实现义务沿用 `D-<域>-<序号>`（见 §9 Trace）。

### D1：宠物子系统以「主进程宿主 + 每实例一个 BrowserWindow」实现，渲染逻辑在各宠物窗口

- 决策：新增 `src/main/pet/`（`PetWindowManager`、`PetWindowController`、物理/命中/持久化模块、`PetDirector` 及子模块）；每只宠物对应一个透明 `BrowserWindow`，加载新增渲染入口 `pet.html`（`?instanceId=`）。
- 理由：满足「单 Electron / 单主进程 / 多窗口、内部 IPC」硬约束（AGENTS.md）；透明、点击穿透、逐实例拖拽/DPI/多屏在 `BrowserWindow` 粒度天然匹配，且现有 `WidgetWindowController` 已验证透明置顶窗可行（`widgetWindow.ts:165-208`）。
- 替代方案：
  - (a) 引入 dsh-pet 的独立宿主/进程 → 拒绝：违反「禁止第二个 Electron 进程 / DSH 宿主」硬约束。
  - (b) 单窗口用 CSS 叠加渲染多只宠物 → 拒绝：透明区域穿透与逐只命中、跨屏/DPI、每只独立位置与大小难以在单窗口边界内可靠实现，且与现有「宠物恒置顶不抢焦点」窗口级语义冲突。
- 影响：`src/main/pet/**` 新增；`electron.vite.config.ts` 增加 `pet` 渲染入口；`electron-builder.yml` 无需额外配置（`out/**` 已打包）。
- 实现义务：D-HOST-01/02、D-RT-01。

### D2：透明置顶与点击穿透 / 命中区

- 决策：宠物窗口以 `frame:false, transparent:true, backgroundColor:'#00000000', skipTaskbar:true, alwaysOnTop:true(screen-saver), focusable:false, resizable:false` 创建；默认 `setIgnoreMouseEvents(true, { forward: true })` 使透明区穿透并把 `mousemove` 转发到渲染层；渲染层按宠物包提供的命中区（`hitRegion`：像素矩形或 alpha 掩码）判定指针是否落在宠物实体，命中的进入/离开经 IPC `pet:setIgnoreMouse` 切换 `ignore=false/true`。
- 理由：Electron `setIgnoreMouseEvents(forward)` + 渲染层命中判定是透明窗口按形状命中的标准做法，可做到"透明区穿透、实体区命中"（spec pet-window-host「点击穿透与按宠物形状命中」）；命中区随宠物包定义，不硬编码。
- 替代方案：
  - (a) 主进程按帧轮询光标坐标做命中 → 拒绝：轮询开销与延迟更大，且与打包素材的解码尺寸耦合；`forward` 已把指针事件送到渲染层。
  - (b) 固定矩形整窗命中 → 拒绝：违反「按宠物实体形状命中」，透明区域会误触。
- 证据：`widgetWindow.ts:176-198` 已使用透明+无边框+screen-saver；`shared/petView.ts` 已有屏幕坐标指针判定模式可借鉴。命中区具体像素边界依赖 dsh-pet 宠物包【待确认 T-4/T-11】：设计中先以 `hitRegion` 契约承接，缺省回退 `{x:0,y:0,width:packSize,height:packSize}`（整窗）并记录 TODO。
- 实现义务：D-HOST-03、D-API-01。

### D3：物理与多屏/DPI 由主进程权威计算，渲染层只做表现同步

- 决策：新增 `src/main/pet/physics.ts`（移植 dsh-pet `shared/physics.ts` 的拖拽/甩抛/边缘反弹/跨屏漫游/DPI 逻辑，参数按 dsh-pet 默认）；窗口位置以主进程为准：拖拽事件经 `pet:drag` 上报，主进程更新 `bounds` 并以 `pet:state-changed` 同步位置/动画提示；多屏以 `screen.getAllDisplays().workArea` 与 `scaleFactor` 计算，复用/迁移现有 `resolvePetPosition` 的"可见区回退"语义（`widgetWindow.ts:42-57`）。
- 理由：声明式位置 + 主进程统一边界约束，避免渲染层与窗口位置脱节（spec pet-render-runtime「物理交互表现」要求"位置变化与宠物窗口宿主一致"）；多显示器/DPI 与 window API 同在主进程。
- 替代方案：(a) 渲染层计算物理并用 `setBounds` IPC 推位置 → 拒绝：每帧 IPC 抖动、与现有 `move` 持久化路径易冲突；(b) 引入第三方物理引擎 → 拒绝：范围应最小，dsh-pet 默认纯函数逻辑足够。
- 证据：`widgetWindow.ts:155-159,198-208`；dsh-pet 物理参数【待确认 T-4】。
- 实现义务：D-HOST-04、D-HOST-07、D-API-01。

### D4：宠物状态持久化到 `app_setting` 单一新 key，不新增表/DDL，旧 key 一次性迁移

- 决策：新 key `pet_subsystem_state`（JSON schema v1），结构见 contracts §3；包含 `version`、`instances[]`（每只 `id/position/size/displayId/visible/packId`）、`activePackId`、`bubbleMode`、`migratedFromWidgetState`。旧 `widget_pet_state` 迁移为第 1 只宠物位置后删除；旧 `widget_state.visible` 作为首次迁移时第 1 只宠物显隐初值；`widget_state` 保留为**桌面卡片窗口**配置（卡片保留，spec pet-legacy-replacement「桌面卡片窗口保留」），宠物子系统迁移后不再读写 `widget_state`。
- 理由：`app_setting` 已是 key-value 设置真源（`schema.ts:59-63`、`settingRepository.ts:44-48`）；宠物状态允许丢失重建（proposal），无需新表/DDL；保证"不保留双份宠物坐标/状态来源"。
- 替代方案：
  - (a) 新建 SQLite 表 → 拒绝：无查询/关联需求、宠物状态可丢弃、遵循"无 DDL 变更"最小化。
  - (b) 继续复用 `widget_pet_state` → 拒绝：违反 D-07 与 spec「旧配置项不再被读取或写入」。
  - 说明（与 spec 字面「清理 `widget_state`」的边界澄清）：`widget_state` 同时承载被保留的桌面卡片窗口状态，若整体删除会导致卡片位置/不透明度丢失；本设计将其收敛为**仅卡片配置**，宠物相关字段（浮标坐标 `widget_pet_state`、`form` 运行态）迁移后清理，属对 spec 的落地解释而非行为偏离，记录于此。
- 影响：`src/main/pet/state.ts`（或 `petStore.ts`）新增；`WidgetWindowController` 移除 pet 分支（D-LEG-02）。
- 实现义务：D-HOST-06、D-LEG-03。

### D5：宠物导演置于主进程，通过「事件订阅 + 只读信号端口 + 意图端口」与业务解耦

- 决策：`PetDirector` 在主进程组合根（`src/main/index.ts`）装配：
  - 业务 → 导演：监听既有 `eventBus` 广播的 `todo:changed`（`TodoService` 已在 create/update/setStatus/delete 广播，`todoService.ts:32,47,59,68`；`eventBus.ts:5-18`），以及把 `SchedulerService` 的 `notify` 回调接入 `director.onReminder(payload)`（现于 `index.ts:226-233`）。业务类（`TodoService`/`SchedulerService`）不 import 宠物代码。
  - 导演 → 业务：通过注入的 `PetBusinessPort` 调用既有 `TodoService` 能力（`list`、`setStatus`，`todoService.ts:75-90,49-60`）；通过只读 `PetSignalPort` 查询 `TodoRepository.listAll('open')` / `listOpenBefore(today)`（`todoRepository.ts:72-79,67-70`）计算最小信号。
  - 导演 → 宠物：向 `PetWindowManager` 下发表现状态/气泡/清单，经 `pet:state-changed` 推送给对应渲染窗口。
- 理由：满足 spec pet-director「唯一双向翻译层」「业务层不直接依赖宠物运行时，宠物运行时不得读写业务数据库或计算提醒规则」；复用既有广播机制，不改业务服务签名。
- 替代方案：
  - (a) 宠物渲染层直接调 `todo:list`/`todo:setStatus` → 拒绝：宠物运行时直接访问业务数据，违反边界。
  - (b) 在 `TodoService` 内直接调用 `petDirector` → 拒绝：业务层依赖宠物，违反依赖方向。
- 证据：`index.ts:130-136`（TodoService 构造注入 eventBus）、`eventBus.ts`、`schedulerService.ts:51-76`。
- 实现义务：D-DIR-01/02/04/05/07、D-LEG-05。

### D6：状态优先级 / 互斥 / 冷却骨架（提醒最高）

- 决策：`PetStateMachine` 维护单实例当前表现状态与气泡槽位；优先级（高→低）：`reminder(100) > userFeedback/celebration(80) > todoChange(60) > idleRandom(20)`。同一时刻仅一个表现状态、一个气泡；低优先级事件在冲突时按队列/丢弃策略处理；同类气泡/状态设冷却默认值（骨架，阶段 3 调参；标注为可配置常量）。提醒状态在展示时长内锁定，不被待办变化或随机待机覆盖；展示结束后回落到当前待办语义决定的常规态。
- 理由：spec pet-bubble「气泡互斥与冷却」、pet-director「状态优先级、互斥与冷却骨架」、D-14 提醒优先级最高。
- 替代方案：纯即时覆盖无队列 → 拒绝：多事件并发会冲突/刷屏；完全抽象优先级框架 → 拒绝：超范围，骨架默认值足够阶段 1-2。
- 证据：无既有实现，全新模块；参数标注【待确认 T-3】（阶段 3 细化，本期默认值见 contracts §4）。
- 实现义务：D-DIR-03、D-BUB-01/03、D-DIR-07。

### D7：气泡文案由导演生成，渲染层只展示

- 决策：四项文案（今日待办数量、无待办提示、新增/完成反馈、最早逾期待办）由 `PetDirector` 基于信号生成 `bubble { type, text, priority, action? }`，渲染层 `PetBubble.vue` 只渲染 `text`/样式；不包含余额/Token/DSH 会话等旧语义。最早逾期待办口径：`todoDate < today && status='open'` 取 `todoDate` 最早一条（`TodoRepository.listOpenBefore(today)` 已按 `todo_date ASC, created_at ASC` 排序，取 `[0]`；不改表）。
- 理由：保证举止语义的正确性集中在一处、渲染层不接触业务数据（边界约束）；复用已验证的 `listOpenBefore` 排序契约。
- 替代方案：渲染层自行拉取待办并组织文案 → 拒绝：宠物运行时访问业务数据+文案规则分散。
- 证据：`todoRepository.ts:67-70`；`reminderPayloadService.ts` 已有 `listOpenBefore` 用法；spec pet-bubble「气泡四项最小文案」「最早逾期待办口径」。
- 实现义务：D-BUB-02、D-DIR-02。

### D8：左键交互——弹出勾选清单后再勾选（本轮 T-10 确认）

- 决策：左键单击宠物实体 → 渲染层发 `pet:intent {type:'left-click'}` → 导演查询当前未完成待办（`TodoRepository.listAll('open')`，按 `todo_date ASC, created_at ASC`）生成勾选清单（上限取前 N 条，N 建议 5，超出提示"打开主窗口查看全部"；N 为骨架常量）随 `pet:state-changed` 下发 → `PetChecklist.vue` 展示，用户点击某条 → `pet:intent {type:'toggle-todo', todoId}` → 导演调用 `TodoService.setStatus({id, completed: 当前为 open?true:false})` → 广播 `todo:changed` → 导演重算状态/气泡；勾选使所有待办均完成时触发庆祝；无未完成待办时单击不产生业务变更、不报错。
- 理由：遵循用户本轮确认（T-10=弹出清单后勾选）；通过导演复用 `TodoService.setStatus`，保证与待办列表一致（spec pet-director「勾选结果与待办列表一致」）。
- 替代方案：(a) 直接勾选最早一条 → 已由用户否决；(b) 渲染层直接调 `todo:setStatus` → 拒绝：违反导演唯一翻译层。
- 证据：`todoService.ts:49-60`；`todoRepository.ts:72-74`；spec pet-director「左键勾选待办」。
- 实现义务：D-DIR-04、D-API-01、D-RT-05。

### D9：提醒改造——宠物气泡最高优先级，下线 ReminderWindow，保留系统通知

- 决策：`SchedulerService` 的 `notify` 回调在组合根改为：`director.onReminder(payload)`（生成提醒气泡并锁定最高优先级）+ 保留既有 `notifier.show(payload)` 系统通知（平台能力，spec 未禁止）；**不再调用 `reminderWindow.open()`**。删除 `ReminderWindowController`、`ReminderApp.vue`/`reminder.html`/`reminder.ts`、`electron.vite.config.ts` 的 `reminder` 输入；移除 IPC `reminder:get`/`reminder:open`（及其在 `types.ts`/`desktop.ts`/`ipc/channels/reminder.ts` 的注册与 `preload` 白名单项）；移除托盘「打开提醒小窗」与 `AppLayout.vue` 的「提醒小窗」按钮。保留提醒规则相关 IPC（`reminder:listRules/saveRule/deleteRule`）与设置页 `ReminderRulesSection`。
- 理由：本轮 T-12 确认「完全下线提醒小窗」；spec pet-bubble「提醒气泡与最高优先级」「不再弹出现有提醒小窗」；保留规则编辑能力不越范围。
- 替代方案：(a) 保留提醒小窗手动入口 → 用户未选；(b) 同时删除系统通知 → 拒绝：属既有平台能力、非 spec 要求的范围。
- 证据：`index.ts:29,134,166,207,226-233`；`tray.ts:29`；`AppLayout.vue:35-41,96-102`；`ipc/channels/reminder.ts:13-16`；`electron.vite.config.ts:22-27`；`types.ts:171-172,208-209`。
- 实现义务：D-LEG-04、D-LEG-05、D-API-01。

### D10：全局快捷键复用 `widget_shortcut`，语义改为显隐宠物（本轮 T-5 确认）

- 决策：保留 `settings:setWidgetShortcut` 通道、`widget_shortcut` 配置键与 `SettingsDTO.widgetShortcut`；`WidgetShortcutManager.onTrigger` 由 `widgetWindow.toggleForm()` 改为 `petWindowManager.toggleVisibility()`（任一宠物可见→全部隐藏；全部隐藏→全部恢复显示）。设置页文案说明改为"显示/隐藏桌面宠物"（仅文案，不改配置键）。
- 理由：本轮 T-5 确认复用现有项；避免额外配置项与迁移。
- 替代方案：新增独立 `pet_shortcut` 配置与设置行 → 已由用户否决。
- 证据：`widgetShortcut.ts:5,61-100`；`index.ts:137-155`；`SettingsDTO.widgetShortcut`（`types.ts:43-52`）。
- 实现义务：D-HOST-05、D-API-01。

### D11：宠物包以渲染层静态资源内置，配置先定义 manifest 契约，dsh-pet 字段待克隆核对

- 决策：宠物包目录 `src/renderer/pet-packs/<packId>/`（`manifest.json` + 动画素材），由 Vite 原样复制到 `out/renderer/pet-packs/`；渲染层通过相对路径加载，离线可用、随单包分发（`electron-builder.yml:15-16` 已打包 `out/**`，无需 `extraResources`）。定义 `PetPackManifest` 契约（见 contracts §3）：`id/name/version/defaultState/states{semantic→animations[]}/hitRegion/size/anchor/bubbleTheme`。本期只内置 `dsh-pet` 默认鱼 `default-fish` 包。exact `config.json` 字段与素材格式（webm VP9-alpha 等）克隆 dsh-pet 后按适配层映射【待确认 T-4/T-9/T-11】；适配层负责把 dsh-pet 原始配置转换为 `PetPackManifest`，避免把未经核对的字段写死进业务逻辑。
- 理由：满足 spec pet-render-runtime「多宠物包切换机制」「内置默认包」「包损坏回退默认」；渲染层静态资源方式与现有 `public`/vite 构建一致，离线单包分发无额外路径问题。
- 替代方案：
  - (a) `extraResources` 放 `resources/pet-packs` 由主进程读盘并自定义协议提供给渲染层 → 拒绝：增加自定义协议/权限复杂度；当前 `out/**` 被打包已足够。
  - (b) 直接把素材 base64 内联 → 拒绝：体积/内存不现实。
- 证据：`electron-builder.yml:13-20`；`electron.vite.config.ts:18-28`；proposal 待确认项 #18/#21；`discover` G-22。
- 实现义务：D-RT-02、D-RT-03、D-RT-05。

### D12：旧宠物链路下线边界与桌面卡片保留

- 决策：
  - 删除 `src/renderer/PetView.vue`、`src/renderer/components/PetMascot.vue`、`src/shared/petView.ts`（指针状态机与两态视觉）。
  - `WidgetRoot.vue` 收敛为仅 `WidgetApp`（卡片），移除 `form` 切换与 `widget:form-changed` 订阅；`WidgetApp.vue` 移除「收起为浮标」按钮与 `collapseToPet()`（原调用 `api.setForm('pet')`，`src/renderer/WidgetApp.vue:14,391-396`），避免旧形态入口可达；`WidgetWindowController` 移除 `pet` 形态相关方法/字段（`form`、`petPosition`、`loadPetPosition`、`persistPet`、`currentPetPosition`、`setForm`、`toggleForm`、`applyFormGeometry` 的 pet 分支、`activateCard`），保留卡片窗口的创建/显隐/位置/宽度/不透明度/置顶/`resolvePetPosition`（迁入宠物物理模块复用）。
  - IPC：移除 `widget:setForm` 通道与 `widget:form-changed` 事件（同步清理 `ipc/channels/widget.ts`、`validate.ts` 的 `validateSetForm`、`register.ts` 注入、`renderer/api/desktop.ts` 的 `setForm`）；`services/broadcast.ts` 的 `BroadcastEvent` 移除 `'widget:form-changed'`、加入 `'pet:state-changed'`；`WidgetStateDTO` 去掉 `form`；`PET_FORM_SIZE`/`WidgetForm` 从 `shared/types.ts` 移除（宠物尺寸改由宠物包/宠物配置提供）。`widget:getState/setState/openMain` 保留服务卡片窗口。
  - 关于页：新增 `src/renderer/pages/AboutPage.vue` + 路由 `/about` + 侧边栏入口；离线展示 dsh-pet 署名与许可（代码 MIT；素材禁止商用、二创公开渠道需署名）。仅新增静态文案，不涉及业务逻辑。
- 理由：spec pet-legacy-replacement 全部 Requirement；"旧形态入口不可达"要求旧 `widget:setForm` 不再可触发；"桌面卡片窗口保留"要求不破坏卡片。
- 替代方案：保留 `WidgetWindowController` 双形态仅隐藏 pet 入口 → 拒绝：旧宠物链路与新宠物子系统并行、存在双份坐标/状态来源，违反 D-13 与 spec。
- 证据：`PetView.vue`、`PetMascot.vue`、`petView.ts`、`WidgetRoot.vue:1-35`、`widgetWindow.ts:65-486`、`types.ts:56-59,184-186,231`、`router.ts`、`AppLayout.vue`。
- 实现义务：D-LEG-01/02/06、D-API-01。

---

## 4. 分层与工程归属

本仓库 `weekly-report-notes` 为 `type: fullstack` 单仓（`project-profile.yaml`），单 Electron 应用，无微服务中心/CSF/PSV/BSV 跨中心调用；本节按 AGENTS.md 五层目标架构映射落点。

| AGENTS 层 | 本次落点 | 证据 |
|---|---|---|
| UI Shell | `src/renderer/pet.html` + `pet.ts` + `PetApp.vue`/`PetBubble.vue`/`PetChecklist.vue`/`PetContextMenu.vue`/`PetStage.vue`；桌面卡片 `WidgetApp.vue`（保留）；主窗口新增 `AboutPage.vue`、设置页新增「桌面宠物」组 | `electron.vite.config.ts`；`src/renderer/router.ts`；`SettingsPage.vue` |
| Application / Orchestration | `src/main/index.ts` 组合根装配 `PetWindowManager`/`PetDirector`/`PetShortcut`/`Scheduler` 回调；`src/main/pet/PetWindowManager.ts` 生命周期编排 | `index.ts:111-246` |
| Business Core | 不变：`TodoService`、`TodoRepository`、`ReminderPayloadService`、`SchedulerService`、`SettingRepository`（仅通过端口调用/被订阅） | `src/main/services/*`、`repositories/*` |
| Pet Subsystem | 新增 `src/main/pet/**`（窗口宿主、物理/命中、持久化、导演）、`src/renderer/pet-*`、`src/renderer/pet-packs/default-fish/**` | 本设计 §5-§8 |
| Platform Services | `tray.ts` 新增宠物恢复项、`widgetShortcut.ts` 语义调整、`notifier.ts` 保留、单实例不变 | `src/main/system/*` |

### 4.1 后端中心归属决策

**N/A** — 本项目为单机 Electron 应用，无 BSV/PSV/CSF 中心与数据库分库；不存在跨中心归属问题。业务数据唯一真源为本地 SQLite（`schema.ts`），宠物子系统不拥有业务表，所有业务查询/写入经 `PetSignalPort`/`PetBusinessPort` 复用 `TodoService`/`TodoRepository`（证据：`todoService.ts`、`todoRepository.ts`）。

### 4.2 同步/异步处理决策

- 处理模式：**同步**（进程内调用）+ 既有 `SchedulerService` 20s 轮询定时器（不改）。
- 判断依据：窗口操作、IPC invoke、状态机/气泡决策均为主进程内存同步逻辑；无长流程/跨中心补偿/后台任务队列需求。
- 用户体验影响：拖拽/甩抛在主进程事件循环内计算，需控制单帧计算量（纯函数、无 IO）；IPC 用 `send` 广播状态，避免渲染层轮询。
- 失败与补偿边界：IPC 校验失败/业务异常走统一 `Envelope` 错误信封（`handle.ts`）；渲染层展示兜底（气泡不显示、清单关闭），不影响业务数据。
- 异步业务组件：**N/A**（不涉及 ET/后台调度组件；不新增异步任务）。

---

## 5. 详细设计 — Pet Subsystem（主进程）

### 5.1 模块清单

| 模块 | 文件（建议落点） | 职责 | 证据/依据 |
|---|---|---|---|
| PetWindowManager | `src/main/pet/PetWindowManager.ts` | 多实例注册表（上限 3）、创建/移除/显示/隐藏/切换可见、显隐变化回调（托盘同步）、持久化协调、转发 IPC 请求 | spec pet-window-host「多开」「显隐与恢复入口」 |
| PetWindowController | `src/main/pet/PetWindowController.ts` | 单实例 `BrowserWindow`（透明/置顶/穿透/命中开关/拖拽/物理/显示器回退） | `widgetWindow.ts:165-208` 为参照 |
| PetPhysics | `src/main/pet/physics.ts` | 纯函数：拖拽夹取、甩抛速度积分、边缘反弹、跨屏、DPI/可见区回退（迁移 `resolvePetPosition`） | `widgetWindow.ts:42-57`；dsh-pet `shared/physics.ts`【待确认 T-4】 |
| PetStateStore | `src/main/pet/PetStateStore.ts` | `pet_subsystem_state` 读写、容错回退默认、旧配置迁移、删除旧 key | D-07；`settingRepository.ts:44-48` |
| PetDirector | `src/main/pet/director/PetDirector.ts` | 双向翻译：业务事件→表现/气泡/清单；意图→业务动作；装配事件订阅与端口 | spec pet-director |
| PetStateMachine | `src/main/pet/director/PetStateMachine.ts` | 优先级/互斥/冷却骨架、提醒锁定、常规态推导 | D6 |
| PetBubblePolicy | `src/main/pet/director/PetBubblePolicy.ts` | 气泡类型选择、文案生成、常驻/偶发模式、冷却 | D7；spec pet-bubble |
| PetPackCatalog | `src/main/pet/PetPackCatalog.ts` | 读取/校验宠物包 manifest（仅 manifest，不读素材二进制）；提供可选包清单与默认回退 | D11；T-4 |
| IPC channels | `src/main/ipc/channels/pet.ts`（新增） | 注册 `pet:*` 通道与校验，经 `handle()` 包信封 | `ipc/register.ts:29-38` |

### 5.2 PetWindowController 窗口配置与生命周期

- 创建参数（参照 `widgetWindow.ts:169-198`，调整为宠物窗口语义）：
  - `width/height`：来自宠物包 `size`（默认 dsh-pet 默认鱼尺寸【待确认 T-4】，未确认前用 96×96 常量占位，与现有 `PET_FORM_SIZE=56` 不同，记录待核对）；
  - `frame:false, transparent:true, backgroundColor:'#00000000', hasShadow:false, resizable:false, maximizable:false, fullscreenable:false, skipTaskbar:true, alwaysOnTop:true, focusable:false`；
  - `webPreferences: { preload: preloadPath(), contextIsolation:true, nodeIntegration:false, sandbox:true }`（与现有窗口一致，`widgetWindow.ts:187-194`）；
  - `win.setAlwaysOnTop(true, 'screen-saver')`（沿用 `widgetWindow.ts:12,196-197`，可挺过 Win+D）；
  - 渲染入口：`loadRenderer(win, 'pet.html')`（沿用 `widgetWindow.ts:34-38` 的开发/生产加载方式），并附带 `?instanceId=<id>` 供渲染层识别实例。
- 不抢焦点：显示用 `showInactive()`（沿用 `widgetWindow.ts:279-292` 的宠物态不抢焦点策略）；`minimize`/`hide` 事件不做强制恢复（宠物窗口独立于卡片，不跟随 Win+D 恢复逻辑；是否需要可配置，保留待模拟验证 TODO）。
- 显隐：`show(instanceId)`、`hide(instanceId)`、`hideAll()`、`showAll()`；`visible` 变化持久化并触发 `onVisibilityChange(anyVisible)`（托盘勾选态，`widgetWindow.ts:86-99` 模式）。
- 多开：`addInstance()`：若 `instances.length >= 3` 返回 `{accepted:false}`（不报错）；否则在默认可见位置偏移生成 `pet-<n>` 并持久化。启动时若 `instances` 为空则创建默认 1 只（使用迁移位置或默认位置）。
- 显示器变更：监听 `screen.on('display-removed'/'display-metrics-changed')`，对每个实例调用 `resolveVisiblePosition` 回退到任一可见屏可用区（迁移 `resolvePetPosition` 语义）。

### 5.3 命中/穿透交互链路

1. 窗口创建后 `win.setIgnoreMouseEvents(true, { forward: true })`（渲染层默认穿透）；
2. 渲染层 `PetStage.vue` 监听 `mousemove`/`pointermove`，用宠物包 `hitRegion`（矩形或 alpha 掩码）判定当前指针是否命中宠物实体；状态翻转时调用 `api.invoke('pet:setIgnoreMouse', { instanceId, ignore: !hit })`；
3. 主进程校验 instanceId 后调用 `win.setIgnoreMouseEvents(ignore, { forward: true })`；
4. 命中态下 `pointerdown` 记录起点：移动超过阈值（沿用 `PET_DRAG_THRESHOLD=4` 语义，`shared/petView.ts:2`）进入拖拽，发 `pet:drag {phase:'start'|'move'|'end', screenX, screenY}`；未超过阈值的抬起视为左键单击 → 发 `pet:intent {type:'left-click'}`；
5. `pointerdown` 落在宠物实体上且为右键 → 打开右键菜单（渲染层），发对应 `pet:intent`。
- 证据：`shared/petView.ts:13-66`（阈值与坐标换算逻辑可迁移）；Electron `setIgnoreMouseEvents` 为平台 API。

### 5.4 物理与敏捷步进

- `PetPhysics.step(state, dt)` 纯函数：输入当前 `{x,y,vx,vy,size}`、每实例 `workArea` 与显示器列表、`scaleFactor`；输出下一帧位置与反弹后的速度；边界按 `workArea` 夹取（不越出可用区），跨屏时切换命中的 display（`screen.getDisplayMatching`）。
- 挂载：主进程 `setInterval`（约 16ms）或 `requestAnimationFrame` 等价定时器驱动活跃甩抛实例；静止实例不跑定时器（节省资源，呼应"性能不设阈值但需合理"）。
- 拖拽期间直接跟随 `pet:drag move`；`end` 时根据最近两点的位移/时间估算速度（velocity）进入甩抛；速度低于阈值则停在原地并持久化。
- 参数（摩擦、 restitution 反弹系数、最大速度、跨屏阈值）取自 dsh-pet 默认【待确认 T-4】，先以命名常量集中定义在 `physics.ts`，便于后续冻结默认参数。
- DPI：所有坐标使用 Electron DIP（`BrowserWindow.setBounds`/`screen` 均为 DIP），渲染层使用 `window.devicePixelRatio` 映射画布像素；不额外缩放窗口尺寸，由 dsh-pet 默认策略决定【待确认 T-4】。

### 5.5 持久化与迁移（PetStateStore）

- 读取流程（启动时）：
  1. 读 `app_setting['pet_subsystem_state']`；存在且可解析 → 校验字段 → 使用；
  2. 不存在/解析失败 → 尝试一次性迁移：读 `widget_pet_state`（形如 `{x,y}`，`widgetWindow.ts:130-142`）作为实例 `pet-1` 的 `position`；读 `widget_state` 的 `visible`（`widgetWindow.ts:101-128`）作为 `pet-1.visible` 初值；生成 `pet_subsystem_state`，置 `migratedFromWidgetState:true`；
  3. 迁移完成后删除 `widget_pet_state`（`SettingRepository` 需新增 `delete(key)` 方法，当前仅有 `deleteFiredBefore`，`settingRepository.ts:32-35,50-52`【新增方法】）；`widget_state` 不删、转由卡片窗口独占；
  4. 无任何旧配置 → 使用默认值（默认位置：主屏可用区右上内缩，同 `resolvePetPosition` 默认；默认包 `default-fish`；可见=true；实例数 1）。
- 容错：任何解析/字段异常 → 记录 `logger.warn` 并回退默认，不阻塞启动；不触碰 `todo`/提醒/汇总表（spec pet-window-host「配置损坏回退默认」、pet-legacy-replacement「替换与迁移不影响业务数据」）。
- 写入：位置/尺寸/显隐/包偏好变更时 `set('pet_subsystem_state', JSON.stringify(state))`（防抖，拖拽结束与落位后写库，参考宠物拖拽节流思路，避免每帧写库）。

### 5.6 PetDirector 编排（步骤化）

**A. 业务信号 → 表现（`recompute()`，被 `todo:changed` 订阅触发）**
1. `PetSignalPort.listOpen()` → 未完成待办集合（`TodoRepository.listAll('open')`，`todoRepository.ts:72-74`）；
2. 计算 `hasOpen = openItems.length > 0`；`todayOpenCount = openItems.filter(todoDate === today).length`；`earliestOverdue = TodoRepository.listOpenBefore(today)[0] ?? null`（`todoRepository.ts:67-70`）；
3. 由 `PetStateMachine` 推导常规语义状态：`hasOpen ? 'focus' : 'idle'`（映射见 §5.7）；
4. `PetBubblePolicy` 根据事件与配置（`bubbleMode`）决定是否生成气泡（今日数量 / 无待办 / 新增反馈 / 完成反馈 / 最早逾期）；
5. 组装 `PetInstanceViewDTO` 经 `PetWindowManager.broadcastState()` 推送 `pet:state-changed`。

**B. 新增/完成反馈**
- `todo:changed` 负载含 `reason: 'create' | 'update' | 'delete' | 'status'` 与 `todoId`（`types.ts:216-220`）；导演在 `reason==='create'` 生成新增反馈气泡、`reason==='status'` 且目标待办变更为 done 生成完成反馈气泡（结合当前 open 集合判断是否全部完成 → 触发庆祝状态 `celebrate`，优先级高于常规 `focus/idle`，低于 `reminder`）；新增待办打断庆祝（`celebrate` 立即结束回 `focus`）。
- 证据：`todoService.ts:32,47,59,68` 广播 payload。

**C. 提醒触发（`onReminder(payload: ReminderPayloadDTO)`）**
1. 优先级置 `reminder` 锁定；2. `PetBubblePolicy` 生成提醒气泡文案（基于 `payload.todayNew`、`payload.openItems` 或"该复盘一下了"提醒语义，不含旧语义，`reminderPayloadService.ts:12-23`）；3. 推送 `pet:state-changed`（状态 `alert`）；4. 设定展示时长（骨架常量【待确认 T-3】），期间待办变化/随机待机不清除提醒气泡；5. 到期或用户主动关闭后重算常规态恢复（spec pet-bubble「提醒展示结束后恢复」）。

**D. 用户意图（`handleIntent(instanceId, intent)`）**
- `left-click`：生成/打开勾选清单（`openItems` 前 N 条，N=5 常量）→ 推送带 `checklist` 的视图状态；
- `toggle-todo`：校验 `todoId` 存在 → 调 `PetBusinessPort.setTodoStatus(todoId, nextCompleted)`（内部 `TodoService.setStatus`）→ `todo:changed` 回流触发 `recompute()`；若全部完成且本次为勾选完成 → 触发庆祝（`celebrate`）；
- `menu-hide-pet`：`PetWindowManager.hide(instanceId)`；
- `menu-quit`：复用现有退出语义（`main/index.ts:83-103 confirmAndQuit` 或 `quitNow`；菜单"退出"按现有确认逻辑）；
- `menu-add-pet`：`PetWindowManager.addInstance()`（≤3）；
- `menu-placeholder`（查看待办/新增待办/提醒设置）：返回 `accepted:false` 且不抛错、不改业务数据（spec「占位菜单项不报错」）。
- 无未完成待办时 `left-click`/`toggle-todo` 均安全返回，不改业务数据（spec「无待办时单击安全」）。

**E. 状态/随机待机**
- 阶段 1-2 仅保留随机待机骨架（低优先级 `idle` 行为，不抢占提醒/反馈）；具体随机节奏为骨架默认值，阶段 3 细化（D-15）。

### 5.7 业务语义 → 宠物包状态映射（复用现有宠物状态）

五语义态（业务层）到宠物包状态 key（渲染层 manifest）的适配约定（映射表具体动画名待拉取 dsh-pet 核对，T-11）：

| 业务语义 | 语义 key（导演下发） | 宠物包 manifest 状态 key（约定） | 说明/优先级 |
|---|---|---|---|
| 空闲/待机 | `idle` | `idle` | 无未完成待办且无提醒；随机待机骨架 |
| 专注/有待办 | `focus` | `focus` | 存在未完成待办且无提醒 |
| 完成/庆祝 | `celebrate` | `celebrate` | 全部待办完成；动作播放后回 `idle` |
| 提醒/警觉 | `alert` | `alert` | 提醒触发；最高优先级（锁定） |
| 休眠/低打扰 | `sleep` | `sleep` | 阶段 3 触发条件，本期不主动进入（保留 key；若宠物包未定义则回退 `idle`） |

- 渲染层仅使用 manifest 已定义的状态/动画；未定义状态回退 `defaultState`（`idle`）；不新增宠物模型或动画素材（spec pet-render-runtime「仅复用现有宠物状态与美术」）。
- 映射表本文为**骨架约定**，dsh-pet 实际状态/动画清单与命名在克隆仓库后核对并回填到 `default-fish/manifest.json`（【待确认 T-11】）；适配异常时按 `idle` 兜底，不阻断显示。

---

## 6. 详细设计 — 渲染运行时与前端设计（frontend-pc：Vue 3）

> 技术栈锁定：Vue `^3.5.47`、vue-router `^4.6.5`、TypeScript `^5.9.3`、electron-vite `^6.0.0`（`package.json:20-35`）；无额外 UI 组件库（现有组件使用原生 CSS + 内联 SVG `AppIcon`）。渲染层沿用 `src/renderer/`（`project-profile.yaml` frontend.pc.source_root）。

### 6.1 新增/变更页面与组件

| 页面/组件 | 路径 | 职责 | 证据/依据 |
|---|---|---|---|
| pet 入口 | `src/renderer/pet.html` + `src/renderer/pet.ts` | 宠物窗口渲染入口，挂载 `PetApp.vue` | 仿 `widget.html`/`widget.ts`（`electron.vite.config.ts:19-28`） |
| PetApp | `src/renderer/pet/PetApp.vue` | 读取 `?instanceId=`，订阅 `pet:state-changed`，组合 Stage/Bubble/Checklist/ContextMenu | 新 |
| PetStage | `src/renderer/pet/PetStage.vue` | 加载宠物包 manifest/动画链，`<video>`/canvas 播放；命中判定；拖拽/右键/左键手势 | D2、D3、D11 |
| PetBubble | `src/renderer/pet/PetBubble.vue` | 渲染导演下发的 `bubble {type,text}`，纯展示 | D7 |
| PetChecklist | `src/renderer/pet/PetChecklist.vue` | 左键勾选清单列表，点击项发 `pet:intent toggle-todo` | D8 |
| PetContextMenu | `src/renderer/pet/PetContextMenu.vue` | 右键菜单骨架：隐藏宠物、新增宠物、退出（可用）；查看待办/新增待办/提醒设置（占位置灰或点击无操作） | D8、spec pet-director「右键菜单骨架」 |
| PetPackLoader | `src/renderer/pet/petPackLoader.ts` | 加载 `pet-packs/<id>/manifest.json`、动画资源、包损坏回退默认 | D11 |
| 桌面卡片 | `src/renderer/WidgetApp.vue`（保留，移除「收起为浮标」按钮与 `collapseToPet()`，`src/renderer/WidgetApp.vue:14,391-396`）；`WidgetRoot.vue` 收敛为仅卡片 | 卡片能力不变 | D12 |
| 设置页 | `src/renderer/pages/SettingsPage.vue` | 新增「桌面宠物」组：宠物包选择（多包机制入口）、气泡展示模式（常驻/偶发）、快捷键说明 | D10、D11、spec pet-bubble |
| 关于页 | `src/renderer/pages/AboutPage.vue` + `router.ts` `/about` + `AppLayout.vue` 入口 | 离线展示 dsh-pet 署名与许可 | spec pet-legacy-replacement「关于页署名」 |

### 6.2 动画链与宠物包加载

- `PetPackLoader.load(packId)`：
  1. 读 `manifest.json` → 校验 `id/states/hitRegion/size`；
  2. 校验失败或素材缺失 → 回退 `default-fish` → 若默认也失败则仅显示占位并记录错误（不崩溃，spec「宠物包资源损坏回退默认」）；
  3. 返回 `{manifest, resolveAnimation(stateKey)}`。
- 播放：当前 `semanticState`（经导演映射）→ manifest 中对应动画列表；播放结束无新状态时按 manifest 的 `next`/循环规则衔接（spec「动画播放结束自动衔接」）【dsh-pet 实际衔接字段待 T-4/T-11 核对，适配层补齐】。
- 物理表现：渲染层不对窗口位置做权威计算；收到 `pet:state-changed` 中的位置/速度提示仅用于本地播放动画（如甩抛姿态）；拖拽时窗口跟随由主进程 `setBounds` 驱动。若需要在窗口内播放"镜像位移"，仅做视觉表现，不写回位置（避免双份位置来源）。

### 6.3 交互细节

- 左键单击（命中态、未拖动）：`pet:intent { type:'left-click' }` → 收到带 `checklist` 的 `PetInstanceViewDTO` → 展示 `PetChecklist`（浮层气泡），点击某项 `pet:intent {type:'toggle-todo', todoId}`；点击空处/按 Esc 关闭（关闭为本地 UI 状态，同时可发 `pet:intent {type:'dismiss-checklist'}` 让导演清除清单，避免清单在别处仍存在）。清单为空时单击无任何变化。
- 右键：命中态 `contextmenu` → `PetContextMenu`；菜单项：`hidden/退出/新增宠物` 发对应 intent；占位三项发 `menu-placeholder`（不报错、不改数据）。
- 提示与文案：气泡文本全部来自导演；渲染层只按 `bubble.type` 选择样式（例如提醒高亮），不自行拼接业务文案。
- 敏感信息：无账号/手机号等敏感信息；只展示待办内容（已有待办明文展示逻辑，`WidgetApp.vue`/`TodayPage.vue` 一致）。

**PetStage 手势与命中判定（关键逻辑伪代码）**

```ts
// 仅当语义为「命中/穿透切换」时调用 IPC，避免高频冗余
function onPointerMove(e: PointerEvent) {
  const hit = isInHitRegion(manifest.hitRegion, e.clientX * devicePixelRatio, e.clientY * devicePixelRatio)
  if (hit !== lastHit) {
    lastHit = hit
    void api.setPetIgnoreMouse({ instanceId, ignore: !hit }) // 透明区穿透，实体区命中
  }
}

function onPointerDown(e: PointerEvent) {
  if (!lastHit) return
  if (e.button === 2) { openContextMenu(e); return }
  if (e.button !== 0) return
  pressing = true; start = { x: e.screenX, y: e.screenY }; moved = false
  void api.petDrag({ instanceId, phase: 'start', screenX: e.screenX, screenY: e.screenY })
}

function onPointerMoveDrag(e: PointerEvent) {
  if (!pressing) return
  if (Math.abs(e.screenX - start.x) + Math.abs(e.screenY - start.y) > DRAG_THRESHOLD) moved = true
  if (moved) void api.petDrag({ instanceId, phase: 'move', screenX: e.screenX, screenY: e.screenY })
}

async function onPointerUp(e: PointerEvent) {
  if (!pressing) return
  pressing = false
  await api.petDrag({ instanceId, phase: 'end', screenX: e.screenX, screenY: e.screenY })
  if (!moved) await api.petIntent({ instanceId, type: 'left-click' }) // 未拖动 = 左键单击
}
```

### 6.4 状态/数据流（前后端对齐）

- 渲染层调用统一走 `src/renderer/api/desktop.ts` 的 `invoke`/`subscribe`/`reportError`（新增 pet API 方法），与既有页面一致。
- 渲染层不直接导入业务 store；宠物窗口只消费 `PetInstanceViewDTO`。
- 设置页新增配置调用走 settings 通道（见 contracts §2）。

---

## 7. 接口契约（摘要；字段级见 `contracts.md`）

> 本项目为单进程内 IPC，无 HTTP/CSF serviceCode；契约"五要素"对应为：通道（路径）/ 处理器（serviceCode 等价）/ 入参 / 出参 / 错误码。

### 7.1 新增 IPC 通道（新增接口）

| 通道 | 处理器 | 入参 | 出参 | 错误码 |
|---|---|---|---|---|
| `pet:getSnapshot` | `PetWindowManager.getSnapshot` | `{instanceId:string}` | `PetInstanceViewDTO` | `ERR_NOT_FOUND_001`(实例不存在), `ERR_VALIDATION_001` |
| `pet:setIgnoreMouse` | `PetWindowController.setIgnoreMouse` | `{instanceId:string; ignore:boolean}` | `{applied:boolean}` | `ERR_VALIDATION_001`, `ERR_NOT_FOUND_001` |
| `pet:drag` | `PetWindowController.handleDrag` | `{instanceId:string; phase:'start'\|'move'\|'end'; screenX:number; screenY:number}` | `{x:number; y:number}` | `ERR_VALIDATION_001`, `ERR_NOT_FOUND_001` |
| `pet:intent` | `PetDirector.handleIntent` | `{instanceId:string; type:PetIntentType; todoId?:string}` | `{accepted:boolean}` | `ERR_VALIDATION_001`, `ERR_NOT_FOUND_001` |
| `settings:setPetPack` | `SettingRepository`/`PetPackCatalog` | `{packId:string}` | `{packId:string}` | `ERR_VALIDATION_001`(未知包) |
| `settings:setPetBubbleMode` | `SettingRepository` | `{mode:'always'\|'occasional'}` | `{mode:'always'\|'occasional'}` | `ERR_VALIDATION_001` |

主进程 → 渲染层事件：
- `pet:state-changed`（payload `PetStateChangedPayload {instanceId, state: PetInstanceViewDTO}`）

### 7.2 修改/移除 IPC 通道

| 通道/事件 | 变更 | 说明 |
|---|---|---|
| `settings:get` | 修改：`SettingsDTO` 新增 `petPackId`、`petBubbleMode`、`petPacks: PetPackOptionDTO[]` | 设置页展示 |
| `settings:setWidgetShortcut` | 语义调整：触发改为宠物显隐；通道与 `widget_shortcut` 不变 | D10 |
| `widget:getState`/`widget:setState`/`widget:openMain` | 保留；`WidgetStateDTO` 去掉 `form`，仅服务桌面卡片 | D12 |
| `widget:setForm` | 移除 | 旧浮标形态入口不可达 |
| `widget:form-changed`（事件） | 移除 | 同上 |
| `reminder:get` / `reminder:open` | 移除 | 提醒小窗下线 |
| `reminder:listRules/saveRule/deleteRule` | 保留 | 提醒规则设置不越范围 |

### 7.3 复用既有能力（不新增业务接口）

- `TodoService.list`、`TodoService.setStatus`（`todoService.ts:75-90,49-60`）— 供 `PetBusinessPort`/`PetSignalPort` 复用；不新增 todo IPC。
- `TodoRepository.listAll`、`listOpenBefore`、`listByDate`、`getById`（`todoRepository.ts`）。
- `SettingRepository.get/set`（`settingRepository.ts:44-48`）；**新增** `SettingRepository.delete(key)` 用于迁移清理旧 key（当前无 delete 通用方法，`settingRepository.ts:32-35` 仅 `deleteFiredBefore` 批量删 fired，不足以删除 `widget_pet_state`）。
- `createEventBus` 广播（`eventBus.ts:5-18`）、`createTray`、`createNotifier`、`WidgetShortcutManager`、`handle()`、`validate*`、`AppError/ERROR_CODES`。

### 7.4 验证与错误信封

- 所有新通道复用 `handle()`（`ipc/handle.ts:4-18`）与 `fail()/ok()` 信封；入参校验在 `src/main/ipc/validate.ts` 新增 `validatePetSnapshot`/`validatePetSetIgnoreMouse`/`validatePetDrag`/`validatePetIntent`/`validatePetPack`/`validatePetBubbleMode`。
- `IPC_CHANNELS` 白名单（`types.ts:190-231`）同步增删；preload 白名单自动生效（`preload/index.ts:12,17`）。

---

## 8. 数据流图（Mermaid sequenceDiagram）

### 8.1 启动恢复与旧配置迁移

```mermaid
sequenceDiagram
    participant Main as main/index.ts(组合根)
    participant Store as PetStateStore
    participant Setting as SettingRepository
    participant Mgr as PetWindowManager
    participant Win as PetWindowController
    participant Render as pet.html(PetApp)
    Main->>Store: loadOrMigrate()
    Store->>Setting: get('pet_subsystem_state')
    alt 存在且可解析
        Setting-->>Store: JSON
    else 不存在/解析失败
        Store->>Setting: get('widget_pet_state') / get('widget_state')
        alt 存在旧配置
            Setting-->>Store: 旧坐标/显隐
            Store->>Setting: set('pet_subsystem_state', 迁移结果)
            Store->>Setting: delete('widget_pet_state')
        else 无旧配置
            Store-->>Store: 默认实例(默认位置/默认包/可见)
        end
    end
    Store-->>Main: PetSubsystemState
    Main->>Mgr: init(state, director)
    Mgr->>Win: create(instanceId, packId, bounds, visible)
    Win->>Render: loadRenderer('pet.html?instanceId=...')
    Render->>Mgr: invoke('pet:getSnapshot',{instanceId})
    Mgr-->>Render: PetInstanceViewDTO
```

### 8.2 提醒触发 → 最高优先级气泡 → 结束恢复

```mermaid
sequenceDiagram
    participant Sched as SchedulerService
    participant Main as main/index.ts
    participant Dir as PetDirector
    participant SM as PetStateMachine
    participant Bubble as PetBubblePolicy
    participant Mgr as PetWindowManager
    participant Render as PetApp
    Sched->>Main: notify(payload)
    Main->>Dir: onReminder(payload)
    Dir->>SM: acquire('reminder', priority=100)
    SM-->>Dir: locked
    Dir->>Bubble: buildReminderBubble(payload)
    Bubble-->>Dir: {type:'reminder', text}
    Dir->>Mgr: broadcastState({state:'alert', bubble})
    Mgr->>Render: event 'pet:state-changed'
    par 展示期间忽略低优先级
        Main->>Dir: todo:changed / idleRandom
        Dir->>SM: tryAcquire(lower) -> rejected while reminder locked
    end
    Dir->>SM: release('reminder') after duration
    Dir->>Dir: recompute() 基于 open 集合
    Dir->>Mgr: broadcastState(常规态)
    Mgr->>Render: event 'pet:state-changed'
```

### 8.3 左键勾选清单 → 业务动作 → 状态/庆祝

```mermaid
sequenceDiagram
    participant Render as PetStage/PetChecklist
    participant IPC as ipc/channels/pet
    participant Dir as PetDirector
    participant Biz as PetBusinessPort(TodoService)
    participant Repo as TodoRepository
    participant Bus as eventBus
    Render->>IPC: invoke('pet:intent',{type:'left-click'})
    IPC->>Dir: handleIntent(left-click)
    Dir->>Repo: listAll('open')
    Repo-->>Dir: openItems
    Dir->>IPC: broadcastState({checklist})
    IPC->>Render: event 'pet:state-changed'
    Render->>IPC: invoke('pet:intent',{type:'toggle-todo',todoId})
    IPC->>Dir: handleIntent(toggle-todo)
    Dir->>Biz: setStatus({id:todoId, completed:true})
    Biz->>Repo: setStatus(...)
    Biz->>Bus: broadcast('todo:changed',{reason:'status',todoId})
    Bus-->>Dir: todo:changed
    Dir->>Repo: listAll('open')
    alt open 集合为空
        Dir->>Dir: stateMachine.acquire('celebrate')
    else 仍有 open
        Dir->>Dir: stateMachine.acquire('focus')
    end
    Dir->>IPC: broadcastState(...)
    IPC->>Render: event 'pet:state-changed'
```

### 8.4 拖拽 / 甩抛物理（窗口位置权威在主进程）

```mermaid
sequenceDiagram
    participant Render as PetStage
    participant IPC as ipc/channels/pet
    participant Win as PetWindowController
    participant Phy as PetPhysics
    participant Store as PetStateStore
    Render->>IPC: invoke('pet:drag',{phase:'start',screenX,screenY})
    IPC->>Win: handleDrag(start)
    loop 拖拽移动
        Render->>IPC: invoke('pet:drag',{phase:'move',screenX,screenY})
        IPC->>Win: setBounds(follow)
    end
    Render->>IPC: invoke('pet:drag',{phase:'end',screenX,screenY})
    IPC->>Win: handleDrag(end) 估算速度
    loop 甩抛 active
        Win->>Phy: step(dt) 计算位置/反弹/跨屏
        Phy-->>Win: nextBounds/velocity
        Win->>Win: setBounds(nextBounds)
    end
    Win->>Store: debounce persist(position)
    Win->>Render: event 'pet:state-changed'(positionHint)
```

---

## 9. 实现义务清单（Trace 基准）

> 下游 tasks 通过 `Trace: D-*` 反溯；每条义务均映射到 specs 与落点。

| Trace ID | 实现义务 | 落点 | 对应 spec / 约束 | 置信度 |
|---|---|---|---|---|
| D-HOST-01 | `PetWindowManager`：多实例注册（默认 1、上限 3）、增删/显隐/广播、显隐回调 | `src/main/pet/PetWindowManager.ts` | pet-window-host 多开/显隐 | 高 |
| D-HOST-02 | `PetWindowController`：透明置顶宠物窗口创建与渲染入口 | `src/main/pet/PetWindowController.ts` | pet-window-host 透明置顶窗 | 高 |
| D-HOST-03 | 点击穿透 + 命中切换（`setIgnoreMouseEvents` + `pet:setIgnoreMouse`） | 主进程 + `PetStage.vue` | pet-window-host 穿透/命中 | 高 |
| D-HOST-04 | `PetPhysics`：拖拽/甩抛/边缘反弹/跨屏/多屏 DPI（迁移 `resolvePetPosition`） | `src/main/pet/physics.ts` | pet-window-host 物理/多屏/DPI | 中（参数待 T-4） |
| D-HOST-05 | 显隐与恢复：托盘恢复项 + 复用快捷键显隐宠物 | `tray.ts`、`widgetShortcut.ts`、`index.ts` | pet-window-host 显隐/恢复 | 高 |
| D-HOST-06 | 状态持久化 + 损坏/丢失回退默认 | `src/main/pet/PetStateStore.ts` | pet-window-host 持久化容错 | 高 |
| D-HOST-07 | 显示器变更回退可见区 | `PetWindowController`/`physics.ts` | pet-window-host 多屏/DPI | 高 |
| D-DIR-01 | `PetDirector` 装配与端口（`PetSignalPort`/`PetBusinessPort`） | `src/main/pet/director/PetDirector.ts`、`index.ts` | pet-director 唯一双向翻译层 | 高 |
| D-DIR-02 | 最小业务信号接入（存在性/今日数/反馈/提醒/最早逾期；阶段 3 信号不接） | `PetSignalPort`、`PetDirector` | pet-director 阶段 1-2 信号 | 高 |
| D-DIR-03 | 状态优先级/互斥/冷却骨架（提醒最高） | `PetStateMachine.ts` | pet-director 优先级骨架、D-14 | 高 |
| D-DIR-04 | 左键勾选清单 + `toggle-todo` 复用 `TodoService.setStatus` | `PetDirector`、`PetChecklist.vue` | pet-director 左键勾选 | 高 |
| D-DIR-05 | 右键菜单意图：隐藏/退出/新增宠物可用、三项占位不报错 | `PetContextMenu.vue`、`PetDirector` | pet-director 右键菜单骨架 | 高 |
| D-DIR-06 | 语义→宠物包状态映射骨架（T-11 待核对，缺失回退 idle） | `PetDirector`、manifest | pet-director 语义映射、pet-render-runtime | 中（T-11） |
| D-DIR-07 | 全部完成庆祝、新增打断庆祝、庆祝后回常态 | `PetDirector`/`PetStateMachine` | pet-bubble 庆祝、pet-director | 高 |
| D-BUB-01 | 气泡系统：单气泡互斥/优先级/冷却 | `PetBubblePolicy.ts`、`PetBubble.vue` | pet-bubble 互斥冷却 | 高 |
| D-BUB-02 | 四项文案生成（无旧语义），导演生成/渲染层展示 | `PetBubblePolicy.ts` | pet-bubble 四项文案 | 高 |
| D-BUB-03 | 提醒气泡最高优先级、不被覆盖、结束后恢复 | `PetDirector`/`PetBubblePolicy` | pet-bubble 提醒气泡 | 高 |
| D-BUB-04 | 气泡模式 `always`/`occasional` 与偏好持久化 | `SettingsPage.vue`、`PetStateStore` | pet-bubble 常驻/偶发 | 高 |
| D-RT-01 | 新增渲染入口 `pet.html/pet.ts/PetApp.vue` 并加入 electron-vite inputs | `electron.vite.config.ts` | pet-render-runtime | 高 |
| D-RT-02 | 宠物包加载器 + 内置 `default-fish` + 损坏回退默认 | `src/renderer/pet/petPackLoader.ts`、`pet-packs/default-fish/**` | pet-render-runtime 动画/素材/回退 | 中（T-4/T-11） |
| D-RT-03 | 多宠物包机制 + 偏好持久化 + 设置页切换入口 | `PetPackCatalog.ts`、`SettingsPage.vue` | pet-render-runtime 多包切换 | 高 |
| D-RT-04 | 物理表现与窗口位置同步（渲染层只消费主进程位置） | `PetStage.vue` | pet-render-runtime 物理交互表现 | 高 |
| D-RT-05 | 不新增宠物状态/模型/动画，未定义状态回退 | `PetPackLoader`/`PetStage` | pet-render-runtime 仅复用现有 | 高 |
| D-LEG-01 | 删除旧 `PetView.vue`/`PetMascot.vue`/`shared/petView.ts`，`WidgetRoot.vue` 收敛为卡片 | 相关文件 | pet-legacy-replacement 移除旧链路 | 高 |
| D-LEG-02 | `WidgetWindowController` 收敛为卡片控制器；移除 `widget:setForm`/`widget:form-changed`；`WidgetStateDTO` 去 `form` | `widgetWindow.ts`、`types.ts`、`register.ts`、`desktop.ts` | pet-legacy-replacement 旧入口不可达 | 高 |
| D-LEG-03 | 旧配置一次性迁移与清理（`widget_pet_state` 删除、`widget_state` 转卡片专用、新增 `SettingRepository.delete`） | `PetStateStore.ts`、`settingRepository.ts` | pet-legacy-replacement 旧配置迁移清理 | 高 |
| D-LEG-04 | 下线 ReminderWindow（文件/入口/通道/托盘/侧边栏） | 相关文件 | pet-legacy-replacement、pet-bubble 提醒改造 | 高 |
| D-LEG-05 | 提醒触发接 `PetDirector.onReminder`，保留系统通知，不再弹小窗 | `main/index.ts` | pet-bubble 提醒最高优先级、D-14/T-12 | 高 |
| D-LEG-06 | 关于页署名与许可（离线静态） | `AboutPage.vue`、`router.ts`、`AppLayout.vue` | pet-legacy-replacement 关于页 | 高 |
| D-API-01 | IPC 通道/类型/校验/白名单增删与 preload 同步 | `types.ts`、`validate.ts`、`ipc/channels/pet.ts`、`register.ts`、`desktop.ts` | 各能力接口契约 | 高 |
| D-API-02 | `SettingsDTO` 扩展与设置页「桌面宠物」组（包/气泡模式/快捷键说明） | `types.ts`、`settings.ts`、`SettingsPage.vue` | pet-render-runtime/pet-bubble | 高 |
| D-API-03 | `SettingRepository.delete(key)` 新增方法 | `settingRepository.ts` | D-LEG-03 | 高 |

---

## 10. 数据库表 DDL 草案

本项目不涉及新增/修改业务表。复用既有 `app_setting` 键值表承载宠物状态；`todo` 等业务表不变（proposal「不新增待办字段」）。

| 表名 | 用途 | 关键字段 | 索引/约束 | 新建/修改/复用 | 证据/出处 |
|---|---|---|---|---|---|
| `app_setting` | 存宠物子系统状态与偏好（新 key `pet_subsystem_state`） | `key TEXT PK`, `value TEXT`, `updated_at INTEGER` | PK(key) | 复用（verify） | `schema.ts:59-63`；`settingRepository.ts:22-28` |
| `todo` | 导演读取未完成/逾期、写完成状态 | `id, content, status, todo_date, completed_at, ...` | `idx_todo_date`、`idx_todo_status_date` | 复用（verify） | `schema.ts:3-16` |
| `reminder_setting` | 提醒触发来源（不变） | `id, kind, fire_times, weekday_scope, ...` | — | 复用（verify） | `schema.ts:44-51`；`schedulerService.ts:47-59` |

- 命名/字符集/分区：不涉及新表；`app_setting` 为既有表，沿用 SQLite/UTF-8。
- 初始化/字典：无新增初始化数据；宠物包目录属于静态资源，非数据库字典。
- **DDL 草案：无**（无需生成 `.sql` 文件）。

---

## 11. 异常处理与兜底策略

| 场景 | 主进程处理 | 前端表现 | 兜底 |
|---|---|---|---|
| `pet_subsystem_state` 解析失败/字段损坏 | `logger.warn`，回退默认位置/默认包/可见；不阻塞启动 | 宠物在默认可见位置显示 | 不触碰业务表；下次写回覆盖损坏值 |
| 旧配置迁移异常 | 捕获异常 → 保留业务数据 → 使用默认宠物配置；不强删旧 key（失败时留待下次） | 宠物显示默认 | 不影响启动与待办功能 |
| 宠物包 manifest/素材缺失或损坏 | `PetPackCatalog` 校验失败回退 `default-fish`；再失败返回空 manifest | 渲染占位/默认；不崩溃 | 运行时不崩溃，业务功能正常 |
| 某实例窗口创建/运行异常 | 捕获并销毁该实例、记录日志，继续其他实例 | 单只宠物消失，其他不受影响 | 业务数据不受影响 |
| 显示器断开/DPI 变化 | `resolveVisiblePosition` 回退可见屏可用区并持久化 | 宠物回到可见区域 | 宠物位置保持可见 |
| IPC 入参非法（instanceId 不存在/字段类型错） | 校验抛 `AppError(ERR_VALIDATION_001/ERR_NOT_FOUND_001)` | `reportError`/忽略；不崩溃 | 状态不变 |
| `toggle-todo` 目标待办已不存在 | `TodoService.setStatus` 抛 `ERR_NOT_FOUND_001` | 清单刷新/轻提示，不崩溃 | 不改其他数据；重算状态 |
| 左键/右键占位菜单项 | 返回 `accepted:false` | 无反应、无错误弹窗 | 业务数据不变 |
| 提醒展示期间待办变化 | 提醒锁定，低优先级事件排队/丢弃 | 提醒气泡保持 | 结束后按最新 open 集合恢复 |
| 甩抛物理数值异常/NaN | 校验并夹取到 workArea 内，重置速度 | 宠物停在边界内 | 持久化有效坐标 |
| 系统通知不可用（既有兜底） | `notifier.show` 失败 → 打开主窗口（`notifier.ts:15-31`） | 主窗口打开 | 提醒气泡仍由宠物展示 |

---

## 12. Risks / Trade-offs

| # | 风险 / 权衡 | 影响 | Mitigation |
|---|---|---|---|
| R1 | dsh-pet 资产/字段/默认参数尚未克隆核对（T-4/T-11） | manifest 字段、宠物尺寸、动画状态名、物理参数可能与实现不符 | 设计以适配层 `PetPackManifest` 隔离；克隆后先核对再落 `default-fish`；缺失时回退 `idle`/默认位置；在 tasks 先安排"核对 dsh-pet"任务 |
| R2 | 透明窗口 + 点击穿透在 Windows 上存在兼容差异（DPI 缩放、多屏） | 命中/拖拽角度偏移或穿透异常 | 命中判定以渲染层实际像素坐标 + `devicePixelRatio` 换算；拖拽/定位用 DIP；多屏用 `workArea` 夹取；技术验证阶段做手动验证清单（阶段 1） |
| R3 | 多开多个透明窗口资源占用 | 长期驻留 CPU/GPU 占用上升 | 静止实例不跑物理定时器；动画按 dsh-pet 默认（不设阈值）；限制上限 3；默认仅 1 只 |
| R4 | 迁移旧配置时误解 `widget_state` 归属导致卡片/宠物状态互相污染 | 卡片位置丢失或双份来源 | `widget_state` 明确仅卡片专用；迁移只读一次、写新 key、删除 `widget_pet_state`；`migratedFromWidgetState` 防重复 |
| R5 | 提醒小窗移除后用户依赖的"查看今日/历史未完成"入口消失 | 体验回退 | 保留主窗口侧边栏进入今日/全部待办；保留提醒规则设置；托盘保留主窗口入口；本期按用户确认下线小窗 |
| R6 | 导演与业务层通过事件+端口解耦可能产生事件顺序/重复触发 | 反馈气泡重复或状态抖动 | 状态机冷却按事件类型去重；`recompute` 幂等（基于当前 open 集合）；意图动作失败不影响状态机 |
| R7 | 多包切换仅内置一套时 UI 入口显得无意义 | 体验困惑 | 设置页仅在有可选包时展示选择器（本期显示"默认鱼（dsh-pet）"），机制预留但不夸大 |
| R8 | 全局快捷键复用 `widget_shortcut` 语义变化与旧习惯冲突 | 用户以为快捷键唤出卡片 | 设置页文案改为"显示/隐藏桌面宠物"；卡片仍可从主窗口/托盘打开 |
| R9 | 主进程事件循环内做物理/持久化影响拖拽流畅度 | 拖拽卡顿 | 物理纯函数轻量；持久化防抖（拖拽结束写库）；不做每帧 IPC 广播 |

---

## 13. 可复用接口清单（Phase 2 源码验证）

**主进程服务/仓储**
- `TodoService.create / updateContent / setStatus / delete / list`（`src/main/services/todoService.ts:29-90`）— 导演通过 `PetBusinessPort`/`PetSignalPort` 复用 `list` 与 `setStatus`。
- `TodoRepository.insert / getById / listByDate / listOpenBefore / listByDateRange / listAll / updateContent / setStatus / delete / transaction`（`src/main/repositories/todoRepository.ts:57-99`）— `listOpenBefore(today)` 提供最早逾期排序；`listAll('open')` 提供未完成集合。
- `SettingRepository.get / set / deleteFiredBefore / listReminderSettings / ...`（`src/main/repositories/settingRepository.ts:44-118`）— 读写 `app_setting`；需新增 `delete(key)`。
- `ReminderPayloadService.build(date?)`（`src/main/services/reminderPayloadService.ts:10-23`）— 提醒 payload 来源。
- `SchedulerService`（`src/main/services/schedulerService.ts:23-88`）— 保留 timer/幂等/回调，仅替换组合根 `notify` 行为。
- `createEventBus()`（`src/main/system/eventBus.ts:5-18`）— `todo:changed` 订阅来源。
- `createNotifier()`（`src/main/system/notifier.ts:6-33`）— 保留系统通知。
- `createTray(deps)`（`src/main/system/tray.ts:19-78`）— 改造 deps：移除 `openReminder`，增加/调整宠物显隐项。
- `WidgetShortcutManager`（`src/main/system/widgetShortcut.ts:23-110`）— 保留，仅改 `onTrigger` 回调目标。
- `resolvePetPosition`（`src/main/windows/widgetWindow.ts:42-57`）— 迁入 `physics.ts` 作为可见区回退复用。
- `handle()` / `fail()` / `ok()`（`src/main/ipc/handle.ts:4-18`、`ipc/error.ts`）、校验函数（`src/main/ipc/validate.ts`）、`AppError/ERROR_CODES`（`src/shared/errors.ts`）。

**渲染层复用**
- `api.invoke / reportError / subscribe`（`src/renderer/api/desktop.ts:20-41`）。
- `WidgetApp.vue` / `AppIcon.vue` / `ToastHost.vue` 等既有组件（卡片保留、宠物气泡可复用图标）。
- `SettingsPage.vue`（新增「桌面宠物」组）、`AppLayout.vue`（新增关于入口/移除提醒小窗入口）。
- 阈值/坐标换算逻辑参考 `src/shared/petView.ts:1-66`（迁移后旧文件删除）。

---

## 14. 已澄清项

| # | 问题 | 结论 | 来源 |
|---|---|---|---|
| 1 | 左键勾选待办交互形式（T-10） | 弹出待办清单后点选勾选 | 本轮设计确认（AskUserQuestion） |
| 2 | 隐藏恢复快捷键（T-5） | 复用现有 `widget_shortcut` / `settings:setWidgetShortcut`，语义改为显隐宠物 | 本轮设计确认 |
| 3 | 多开上限与新增入口（T-6） | 默认上限 3，右键菜单提供新增宠物入口 | 本轮设计确认 |
| 4 | 提醒小窗去向（T-12） | 完全下线 ReminderWindow 及其入口/通道，保留系统通知 | 本轮设计确认 |
| 5 | 旧配置迁移范围与卡片保留 | `widget_pet_state` 迁移后删除；`widget_state` 收敛为卡片专用；宠物状态存新 key | D-07、spec、源码 `widgetWindow.ts` |
| 6 | 逾期口径 | `todoDate < today && status='open'` 取最早一条，不改表 | C-02、spec pet-bubble |
| 7 | 提醒优先级 | 提醒触发优先级最高，覆盖 AGENTS 原优先级 | D-14、C-07 |
| 8 | 本次范围 | 仅阶段 1-2 | D-01、C-01 |
| 9 | 许可与署名 | dsh-pet 代码 MIT、素材禁商用、二创公开渠道需署名；署名放关于页 | D-03、D-18、C-09/C-12 |

---

## 15. 待确认项

| # | 问题 | 影响 | 建议确认/查证路径 | 置信度 |
|---|---|---|---|---|
| T-4 | dsh-pet 仓库实际资产清单与格式（webm VP9-alpha、`config.json` 字段、宠物尺寸、动画状态/衔接字段、物理默认参数、打包体积） | 影响 `PetPackManifest` 字段、`PetPhysics` 参数、`default-fish` 资源与打包 | 克隆 `PC2005-cloud/dsh-pet`，核对 `shared/physics.ts` 与 `pet/<种类>-config.json`、素材目录；回填 manifest 与常量 | 中 |
| T-11 | dsh-pet 现有状态/动画清单及与五语义态的映射表 | 影响 `PetDirector` 语义→状态映射、庆祝/提醒动作可用性 | 拉取仓库后核对动画/状态定义，回填 §5.7 与 `default-fish/manifest.json`；缺失回退 `idle` | 中 |
| T-3 | 休眠态触发条件与状态互斥/冷却具体时长 | 阶段 3 实现依赖；本期用骨架默认值（见 contracts §4） | 阶段 3 由用户确认；本期常量集中定义便于调整 | 中 |
| T-9 | 宠物素材打包体积影响（已选内置渲染静态资源方案，需核对体积） | 安装包体积 | 克隆素材后测量；`electron-builder.yml` 已打包 `out/**` | 中 |
| T-7（新增） | 宠物命中区具体像素边界（alpha 掩码还是矩形） | 命中精度与性能 | 与 T-4 一并在 `default-fish/manifest.json` 中确认；缺省回退整窗 | 中 |
| T-8（新增） | 宠物窗口最小尺寸/默认尺寸与 DPI 缩放策略细节 | 显示比例与命中正确性 | 与 T-4 一并核对 dsh-pet 默认；缺省 96×96 占位 | 中 |
