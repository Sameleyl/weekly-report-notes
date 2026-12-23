# 契约清单：desktop-pet-subsystem

> 档位：Full ｜ design-mode：direct
> 本文件是 apply 阶段的正式契约清单，仅抽取 `design.md` 已确认的接口、数据、状态/枚举、配置、前端契约与 Apply 不得改变的设计决策；不从待确认项新增契约。本项目为单机 Electron 内部 IPC，无 OUTBOUND/INBOUND 外部协议。
> 错误信封统一：`Envelope<T> = { ok:true; data:T } | { ok:false; error:{ code, message, details? } }`（`src/shared/errors.ts`、`src/main/ipc/handle.ts`）。

---

## 1. 场景与能力边界

| 场景 | 能力 | 边界 |
|---|---|---|
| S-A 启动与恢复 | 宠物窗口宿主启动、恢复位置/显隐/宠物包、旧配置迁移 | 只读 `app_setting`，不读业务表；失败回退默认 |
| S-B 桌面交互 | 透明穿透 + 实体命中、拖拽/甩抛/边缘反弹/跨屏/多屏 DPI、多开 | 窗口宿主只做窗口/位置/显隐；不读写业务库、不算提醒规则 |
| S-C 渲染表现 | 宠物包加载、动画链、物理表现同步、多宠物包切换 | 只消费导演下发的 `PetInstanceViewDTO`；不访问业务数据 |
| S-D 气泡/提醒 | 四项气泡文案、常驻/偶发、全部完成庆祝、提醒最高优先级 | 文案由导演生成；渲染层只展示 |
| S-E 导演/意图 | 最小业务信号接入、状态优先级/互斥/冷却骨架、左键清单勾选、右键菜单骨架 | 唯一双向翻译层；复用 `TodoService`，不新增业务接口 |
| S-F 旧链路清理 | 移除旧浮标/旧宠物组件/`ReminderWindow`；保留桌面卡片；关于页署名 | 阶段 3-5 不在本契约内 |

---

## 2. 接口契约

> 五要素：通道（路径）/ 处理器（serviceCode 等价）/ 入参字段 / 出参字段 / 错误码与超时语义。IPC 为本地进程内调用，无网络超时；处理器异常经 `handle()` 转 `Envelope`。

### 2.1 新增 IPC 通道

| Trace/决策 | 通道 | 处理器 | 入参（字段/类型/必填） | 出参（字段/类型） | 异常/超时 | Apply 约束 |
|---|---|---|---|---|---|---|
| D-API-01, D-HOST-02 | `pet:getSnapshot` | `PetWindowManager.getSnapshot(input)` | `{ instanceId: string //必填 }` | `PetInstanceViewDTO`（见 §3.3） | `ERR_VALIDATION_001`：instanceId 非字符串/为空；`ERR_NOT_FOUND_001`：实例不存在 | 该通道必须在 `IpcContract`、`IPC_CHANNELS`、`validate.ts`、`ipc/channels/pet.ts`、`renderer/api/desktop.ts` 同步登记 |
| D-API-01, D-HOST-03 | `pet:setIgnoreMouse` | `PetWindowController.setIgnoreMouse(input)` | `{ instanceId: string //必填; ignore: boolean //必填 }` | `{ applied: boolean }` | `ERR_VALIDATION_001`：ignore 非布尔/instanceId 非法；`ERR_NOT_FOUND_001`：实例不存在 | 主进程必须调用 `win.setIgnoreMouseEvents(ignore, { forward: true })`；窗口销毁时安全忽略 |
| D-API-01, D-HOST-04 | `pet:drag` | `PetWindowController.handleDrag(input)` | `{ instanceId: string //必填; phase: 'start'\|'move'\|'end' //必填; screenX: number //必填有限; screenY: number //必填有限 }` | `{ x: number; y: number }`（该实例窗口左上角 DIP 坐标） | `ERR_VALIDATION_001`：phase 非枚举或坐标非有限；`ERR_NOT_FOUND_001`：实例不存在 | `end` 阶段由主进程估算速度并进入甩抛；位置最终由主进程 `setBounds` 决定并持久化 |
| D-API-01, D-DIR-04/05 | `pet:intent` | `PetDirector.handleIntent(input)` | `{ instanceId: string //必填; type: PetIntentType //必填，见 §4.3; todoId?: string //type='toggle-todo' 时必填 }` | `{ accepted: boolean }` | `ERR_VALIDATION_001`：type 非枚举/坐标/字段缺失；`ERR_NOT_FOUND_001`：实例或 todoId 不存在（toggle-todo 业务不存在由 `TodoService` 抛） | 占位菜单项必须返回 `accepted:false` 且不抛错、不改数据；`toggle-todo` 必须经 `TodoService.setStatus`；`left-click` 发送后通过 `pet:state-changed` 下发 `checklist` |
| D-API-02, D-RT-03 | `settings:setPetPack` | settings 通道处理器（写入 `pet_subsystem_state.activePackId`） | `{ packId: string //必填 }` | `{ packId: string }` | `ERR_VALIDATION_001`：packId 为空或不在可用宠物包清单（`PetPackCatalog` 校验） | 写入新配置 key，不写 `widget_state`；不可用包来源由 `PetPackCatalog` 提供（本期仅 `default-fish`） |
| D-API-02, D-BUB-04 | `settings:setPetBubbleMode` | settings 通道处理器（写入 `pet_subsystem_state.bubbleMode`） | `{ mode: 'always'\|'occasional' //必填 }` | `{ mode: 'always'\|'occasional' }` | `ERR_VALIDATION_001`：mode 非枚举 | 写入新配置 key，并通知导演按新模式刷新气泡策略 |

### 2.2 主进程 → 渲染层事件（新增）

| Trace/决策 | 事件 | 载荷 | 说明 | Apply 约束 |
|---|---|---|---|---|
| D-API-01, D-DIR-01 | `pet:state-changed` | `PetStateChangedPayload { instanceId: string; state: PetInstanceViewDTO }` | 导演/宿主向所有宠物窗口广播；渲染层按自身 `instanceId` 过滤 | 必须加入 `APP_EVENTS`（`src/shared/types.ts`）与 preload 白名单（`preload/index.ts`） |

### 2.3 修改的既有 IPC 契约

| Trace/决策 | 通道 | 入参 | 出参 | 变更点 | Apply 约束 |
|---|---|---|---|---|---|
| D-API-02 | `settings:get` | `undefined` | `SettingsDTO`（新增字段，见 §3.4） | 新增 `petPackId`、`petBubbleMode`、`petPacks` | 原字段保持兼容；`settings:get` 读取 `pet_subsystem_state`，缺省返回默认值 |
| D10 | `settings:setWidgetShortcut` | `{ accelerator: string }` | `{ accelerator: string; registered: boolean }` | 通道/配置键 `widget_shortcut` 不变，触发行为改为宠物显隐 | 不得改名或新增独立快捷键配置 |
| D12 | `widget:getState` / `widget:setState` / `widget:openMain` | 保持 | `WidgetStateDTO` | 去掉 `form` 字段 | 仅服务桌面卡片；保存/返回字段不含 `form` |

### 2.4 移除的 IPC 通道/事件

| Trace/决策 | 通道/事件 | 处理 | Apply 约束 |
|---|---|---|---|
| D-LEG-02 | `widget:setForm` | 删除通道 | 从 `IpcContract`、`IPC_CHANNELS`、通道注册、preload 白名单、`desktop.ts` 移除 |
| D-LEG-02 | `widget:form-changed` | 删除事件 | 从 `APP_EVENTS`、`WidgetRoot.vue` 移除 |
| D-LEG-04 | `reminder:get` | 删除通道 | 从 `IpcContract`、`IPC_CHANNELS`、`ipc/channels/reminder.ts`、`desktop.ts` 移除 |
| D-LEG-04 | `reminder:open` | 删除通道 | 同上；同时移除 `reminderWindow.ts`、`ReminderApp.vue`、`reminder.html`、`reminder.ts`、`electron.vite.config.ts` 的 `reminder` 输入、`tray.ts`/`AppLayout.vue` 入口 |
| — | `reminder:listRules` / `reminder:saveRule` / `reminder:deleteRule` | **保留** | 不得删除，提醒规则设置仍在用 |

### 2.5 OUTBOUND 外部协议字段映射

**N/A** — 本 change 不调用任何外部协议/HTTP/SDK/MQ/网关（proposal「无其他外部系统」；AGENTS.md 禁止本机 HTTP）。

### 2.6 INBOUND 入站协议字段映射

**N/A** — 本 change 不接收任何外部入站协议；所有输入来自本地渲染进程内部 IPC。

---

## 3. 数据契约

### 3.1 持久化配置：`app_setting['pet_subsystem_state']`（新增 key）

JSON schema v1：

```ts
interface PetSubsystemState {
  version: 1
  activePackId: string                    // 默认 'default-fish'
  bubbleMode: 'always' | 'occasional'     // 默认 'always'
  migratedFromWidgetState: boolean        // 迁移完成标记，防重复迁移
  instances: PetInstanceState[]            // 默认 1 只，长度 1..3
}

interface PetInstanceState {
  id: string                               // 如 'pet-1'，创建时生成（UUID 或递增 id）
  packId: string                           // 默认 'default-fish'，可与 activePackId 一致
  position: { x: number; y: number }       // DIP 坐标，窗口左上角
  size: number                             // 宠物窗口边长（DIP）；默认来自宠物包 manifest【待确认 T-4/T-8】
  displayId: number | null                 // 最近所在显示器 id（可空）
  visible: boolean                         // 默认 true
  suspended?: boolean                      // 预留：宠物包不支持的状态由导演降级使用
}
```

- 校验规则：`version` 必须为 1；`instances` 必须为数组且长度 1..3，不足 1 时补 1 只默认实例，超出 3 截断并 `logger.warn`；字段类型/范围非法按 scripts 见 §3.1.1 逐项回退默认值。
- 容错回退：整 key 无法解析 → 整体回退默认状态（默认位置：主屏可用区右上内缩（复用 `resolvePetPosition` 默认公式），默认包 `default-fish`，`bubbleMode:'always'`，1 只实例）；记录 `logger.warn`。
- 写入时机：位置变更（拖拽/物理落位后防抖）、显隐变更、宠物包切换、气泡模式切换、多开增删。绝不写 `widget_state`。

#### 3.1.1 旧配置迁移规则

| 旧 key | 迁移读取 | 写入新 key 字段 | 迁移后动作 |
|---|---|---|---|
| `widget_pet_state`（`{x:number,y:number}`） | `pet-1.position = {x,y}`（若字段有效） | `instances[0].position` | 迁移成功后 `SettingRepository.delete('widget_pet_state')` |
| `widget_state`（`{visible?:boolean,...}`） | `pet-1.visible = parsed.visible ?? true` | `instances[0].visible` | **保留** `widget_state` 作为桌面卡片窗口配置，宠物子系统不再读写它 |
| `pet_subsystem_state` 已存在且可解析 | — | — | 不迁移、不删除任何旧 key（防重复） |
| 旧 key 均不存在 | — | 使用默认值 | 不报错 |

- 迁移异常处理：任一步抛错 → 记录日志，使用默认宠物配置并继续启动；不删除旧 key、不触碰任何业务表；下次启动可重试。
- Apply 约束：必须在 `PetStateStore` 内实现，禁止在 `WidgetWindowController` 或渲染层做迁移。

### 3.2 宠物包 manifest：`src/renderer/pet-packs/<packId>/manifest.json`

```ts
interface PetPackManifest {
  id: string                       // 'default-fish'
  name: string                     // 'dsh-pet 默认鱼'
  version: string
  attribution: string              // 署名文本（dsh-pet）
  defaultState: PetPackStateKey    // 默认 'idle'
  size: number                     // 宠物显示边长（px，DIP 对齐）【待确认 T-4/T-8】
  hitRegion: { x: number; y: number; width: number; height: number } | { alphaMask: string }  // 命中区【待确认 T-7】
  states: Record<PetPackStateKey, { animations: PetPackAnimation[] }>
}

type PetPackStateKey = 'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'

interface PetPackAnimation {
  id: string
  src: string                      // 相对 manifest 的资源路径，如 'assets/idle.webm'
  loop?: boolean
  next?: string                    // 播完衔接下一动画 id；缺省循环当前或回到 defaultState【T-4 核对】
}
```

- 契约约束：`src` 必须为包内相对路径；加载器校验 manifest 结构，失败回退 `default-fish`，再失败显示占位且不崩溃。
- 真实 dsh-pet `config.json` 字段与 `PetPackManifest` 的映射由适配层负责，待克隆后补齐【T-4/T-11】；apply 阶段不得凭空写死未经核对的 dsh-pet 字段名。

### 3.3 渲染层视图 DTO

```ts
interface PetInstanceViewDTO {
  instanceId: string
  packId: string
  visible: boolean
  size: number
  position: { x: number; y: number }
  semanticState: PetSemanticState         // 见 §4.1
  animationKey: PetPackStateKey | string  // 语义映射后的宠物包状态 key
  bubble: PetBubbleView | null
  checklist: PetChecklistView | null
  canAddPet: boolean                       // 是否还可新增（instances.length < 3）
}

interface PetBubbleView {
  id: string                 // 去重/幂等 id
  type: BubbleType           // 见 §4.2
  text: string               // 导演生成的完整文案（不含旧语义）
  priority: number           // 见 §4.4
}

interface PetChecklistView {
  items: PetChecklistItem[]
  totalOpenCount: number     // 未完成总数（可大于 items 数）
  truncated: boolean         // items 是否被截断（上限 N=5 常量）
}

interface PetChecklistItem {
  id: string
  content: string
  todoDate: string           // 'YYYY-MM-DD'
  overdue: boolean           // todoDate < 今天
}
```

### 3.4 设置 DTO 扩展

`SettingsDTO`（`src/shared/types.ts:43-52`）新增：

```ts
interface PetPackOptionDTO { id: string; name: string; isDefault?: boolean }

interface SettingsDTO {
  // 既有字段不动
  petPackId: string
  petBubbleMode: 'always' | 'occasional'
  petPacks: PetPackOptionDTO[]
}
```

- 缺省值：`petPackId='default-fish'`、`petBubbleMode='always'`、`petPacks=[{id:'default-fish',name:'dsh-pet 默认鱼',isDefault:true}]`（本期仅内置一套）。

### 3.5 `WidgetStateDTO` 变更

- 移除字段：`form: WidgetForm`。
- 其余字段保持：`x, y, width, opacity, visible, pinned`（仅服务桌面卡片窗口）。
- 移除类型：`WidgetForm`、`WidgetFormChangedPayload`、`PET_FORM_SIZE`（从 `src/shared/types.ts` 移除；像素尺寸由宠物包 manifest/配置提供）。

---

## 4. 状态/枚举契约

### 4.1 业务语义状态（`PetSemanticState`）

`'idle' | 'focus' | 'celebrate' | 'alert' | 'sleep'`

| 语义 | 进入条件 | 退出条件 | 映射宠物包状态 key |
|---|---|---|---|
| `idle` | 无未完成待办且无提醒/反馈 | 出现待办/提醒/反馈 | `idle` |
| `focus` | 存在未完成待办且无提醒 | 全部完成/提醒触发 | `focus` |
| `celebrate` | 勾选/完成使全部待办完成 | 动作播放结束、或被新增待办打断 | `celebrate` |
| `alert` | 提醒触发（`onReminder`） | 展示时长结束或用户关闭 | `alert` |
| `sleep` | 阶段 3（本期不主动进入） | — | `sleep`（未定义则回退 `idle`） |

### 4.2 气泡类型（`BubbleType`）

`'reminder' | 'todo-count' | 'no-todo' | 'todo-added' | 'todo-completed' | 'overdue'`

| 类型 | 触发信号 | 文案来源 | 是否含业务数据 |
|---|---|---|---|
| `reminder` | `SchedulerService.notify` → `director.onReminder(payload)` | 由 `payload.todayNew`/`openItems` 生成提醒文案 | 是（待办语义） |
| `todo-count` | `hasOpen && todayOpenCount > 0` | 今日待办数量 | 是 |
| `no-todo` | `!hasOpen` | 无待办提示 | 否 |
| `todo-added` | `todo:changed reason='create'` | 新增反馈（可用数量摘要） | 是 |
| `todo-completed` | `reason='status'` 且变为 done | 完成反馈（可用数量摘要） | 是 |
| `overdue` | `earliestOverdue != null` | 最早逾期待办内容（`todoDate` 最早一条） | 是 |

- 文案必须不包含余额/Token/DSH 会话/Agent 会话状态等旧语义（spec pet-bubble）。

### 4.3 意图类型（`PetIntentType`）

`'left-click' | 'toggle-todo' | 'menu-add-pet' | 'menu-hide-pet' | 'menu-quit' | 'menu-placeholder' | 'dismiss-checklist'`

| 意图 | 触发 | 处理 | 约束 |
|---|---|---|---|
| `left-click` | 命中态左键单击（位移 ≤ 阈值） | 导演生成/打开勾选清单 | 无未完成待办时安全返回、不改数据 |
| `toggle-todo` | 清单项点击 | 导演 → `TodoService.setStatus({id, completed})` | `todoId` 必填；结果与待办列表一致 |
| `menu-add-pet` | 右键「新增宠物」 | `PetWindowManager.addInstance()` | 上限 3，超限返回 `accepted:false` |
| `menu-hide-pet` | 右键「隐藏宠物」 | 隐藏对应实例 | 可通过托盘/快捷键恢复 |
| `menu-quit` | 右键「退出」 | 复用现有退出语义（确认后退出） | 不改变退出语义 |
| `menu-placeholder` | 查看待办/新增待办/提醒设置 | 返回 `accepted:false` | 不报错、不改数据 |
| `dismiss-checklist` | 清单关闭（点击空白/Esc） | 导演清除清单 | 不改业务数据 |

### 4.4 优先级与冷却骨架（可调常量）

| 来源 | 优先级值 | 说明 |
|---|---|---|
| 提醒触发 `reminder` | 100 | 最高，锁定展示时长内不被覆盖 |
| 用户反馈/庆祝（`todo-completed`、`celebrate`） | 80 | — |
| 待办变化（`todo-count`、`todo-added`、`overdue`、`no-todo`） | 60 | — |
| 随机待机 | 20 | 骨架，阶段 3 细化 |

冷却默认（骨架，阶段 3 调参，【待确认 T-3】）：`reminder` 展示时长 8000ms；`todo-completed`/`todo-added` 冷却 3000ms；`todo-count` 冷却 60000ms；`overdue` 冷却 300000ms；`celebrate` 动作时长按宠物包动画实际时长（无则 6000ms）。互斥：同一时刻至多 1 个 `bubble`，`checklist` 与 `bubble` 可并存但 `reminder` 优先展示。

### 4.5 命中区约定

- 命中判定优先使用 `manifest.hitRegion`；若为 `{alphaMask}` 则渲染层按遮罩像素判定；若缺失或非法，回退整窗矩形 `{x:0,y:0,width:manifest.size,height:manifest.size}`。

---

## 5. 配置契约

| 配置项 | 类型/位置 | 值/默认 | 归属/证据 | Apply 约束 |
|---|---|---|---|---|
| `app_setting['pet_subsystem_state']` | SQLite 行（key-value） | 见 §3.1 | `schema.ts:59-63` 既有表 | 新增 key；不得改表结构 |
| `app_setting['widget_state']` | SQLite 行 | 仅卡片字段 `{x,y,width,opacity,visible,pinned}` | `widgetWindow.ts:9,144-148` | 宠物子系统不再读写；卡片保留使用 |
| `app_setting['widget_pet_state']` | SQLite 行 | 迁移后删除 | `widgetWindow.ts:10,130-153` | 迁移后不再读取/写入 |
| `app_setting['widget_shortcut']` | SQLite 行 | 默认 `DEFAULT_WIDGET_SHORTCUT`（`shared/shortcut.ts`） | `widgetShortcut.ts:5` | 不变；仅触发目标改为宠物显隐 |
| 宠物包目录 | `src/renderer/pet-packs/<packId>/` | 内置 `default-fish` | D11 | 经 Vite 复制到 `out/renderer/pet-packs/`；不写 `extraResources` |
| 渲染入口 | `electron.vite.config.ts` renderer.input | 新增 `pet`，移除 `reminder` | `electron.vite.config.ts:19-28` | 必须同步移除 `reminder` 输入 |
| 宠物尺寸默认 | 常量（`default-fish/manifest.size`） | 占位 96（【待确认 T-4/T-8】） | design §5.2 | 以 manifest 为准，不得散落硬编码 |
| 物理参数默认 | `src/main/pet/physics.ts` 命名常量 | dsh-pet 默认（【待确认 T-4】） | design §5.4 | 集中定义，便于核对替换 |

---

## 6. 前端契约

### 6.1 渲染入口与组件

| 组件/文件 | 契约 |
|---|---|
| `src/renderer/pet.html` / `pet.ts` / `pet/PetApp.vue` | 从 `location.search` 读取 `instanceId`；挂载时 `pet:getSnapshot`，订阅 `pet:state-changed`；按 `semanticState/animationKey` 驱动 `PetStage` |
| `src/renderer/pet/PetStage.vue` | 加载 `pet-packs/<packId>/manifest.json` + 动画；`pointermove` 命中判定 → `pet:setIgnoreMouse`；拖拽阈值 4px → `pet:drag`；未拖动左键抬起 → `pet:intent left-click`；右键 → 菜单 |
| `src/renderer/pet/PetBubble.vue` | 仅渲染 `bubble.text`，按 `bubble.type` 选择样式（提醒高亮）；不拼接业务文案 |
| `src/renderer/pet/PetChecklist.vue` | 展示 `checklist.items`；点击项 → `pet:intent {type:'toggle-todo', todoId}`；`truncated` 时提示打开主窗口；Esc/空白 → `dismiss-checklist` |
| `src/renderer/pet/PetContextMenu.vue` | 菜单项固定五项 + 新增宠物；隐藏/退出/新增可用；查看待办/新增待办/提醒设置点击发 `menu-placeholder` 且不报错 |
| `src/renderer/pet/petPackLoader.ts` | 加载/校验 manifest，失败回退 `default-fish`，再失败占位不崩溃 |
| `src/renderer/WidgetRoot.vue` | 仅渲染 `WidgetApp`（卡片），移除 `PetView` 与 `form` 切换 |
| `src/renderer/pages/SettingsPage.vue` | 新增「桌面宠物」组：宠物包下拉（来自 `settings.petPacks`/`petPackId`，调用 `settings:setPetPack`）、气泡模式开关（常驻/偶发，调用 `settings:setPetBubbleMode`）、快捷键说明改为显示/隐藏宠物 |
| `src/renderer/pages/AboutPage.vue` + `router.ts` `/about` + `AppLayout.vue` | 离线展示 dsh-pet 署名与许可（代码 MIT；素材禁止商用、二创公开渠道需署名） |
| `src/renderer/api/desktop.ts` | 新增 `getPetSnapshot/setPetIgnoreMouse/petDrag/petIntent/setPetPack/setPetBubbleMode` 封装；移除 `getReminder/openReminder/setForm` |

### 6.2 渲染层约束

- 宠物窗口渲染层不得 import 业务 store（`useTodos`/`useSummary`/`useSettings` 等）；只消费 `PetInstanceViewDTO`。
- 渲染层不计算权威窗口位置；不写位置到主进程（拖拽只发 `pet:drag` 原始屏幕坐标，位置由主进程 clamp 后下发）。
- 渲染层不得展示余额/Token/DSH 会话等旧语义。
- 关于页文案为静态内容，离线可见，不发起网络请求。

---

## 7. Apply 阶段不得改变的设计决策

1. 单 Electron / 单主进程 / 多窗口；不引入 DSH 宿主、Cordis、Web overlay、本机 HTTP、第二个 Electron 进程（AGENTS.md、D-02）。
2. 宠物子系统四边界与依赖方向：业务层不依赖宠物；宠物运行时/渲染层不访问业务数据；仅经 `PetDirector` 连接（spec pet-director）。
3. 宠物状态唯一来源 `app_setting['pet_subsystem_state']`；不新增表/DDL；`widget_state` 仅卡片、宠物不再读写；`widget_pet_state` 迁移后删除（D4、D-07）。
4. 提醒触发优先级最高，且不再弹 `ReminderWindow`；保留系统通知（D9、D-14、T-12）。
5. 左键 = 弹出清单后勾选（T-10）；右键菜单隐藏/退出/新增宠物可用、三项占位不报错（D8、T-6）。
6. 全局快捷键复用 `widget_shortcut` / `settings:setWidgetShortcut`，语义改为显隐宠物（D10、T-5）。
7. 多开上限 3、默认 1（T-6）。
8. 不新增宠物状态/模型/动画；复用宠物包既有状态与动画，未定义回退 `idle`（D-15、pet-render-runtime）。
9. 移除 `widget:setForm`、`widget:form-changed`、`reminder:get`、`reminder:open`；保留提醒规则通道（D12、D9）。
10. 宠物包以渲染层静态资源内置，经 Vite 输出到 `out/renderer/pet-packs/`（D11）。
11. 关于页离线静态署名（D18、D12）。

---

## 8. Trace 引用

| Trace ID | 契约章节 | Apply 约束 |
|---|---|---|
| D-HOST-01 | §2.1 `pet:intent`(menu-add-pet)、§3.1、§5 | 实例上限 3；默认 1；显隐/新增持久化 |
| D-HOST-02 | §2.1 `pet:getSnapshot`、§4.1 | 每实例一个 BrowserWindow，入口 `pet.html?instanceId=` |
| D-HOST-03 | §2.1 `pet:setIgnoreMouse`、§4.5 | 命中判定基于 manifest.hitRegion；缺省整窗回退 |
| D-HOST-04 | §2.1 `pet:drag`、§5 物理参数 | 位置权威在主进程；参数集中常量 |
| D-HOST-05 | §2.3 `settings:setWidgetShortcut`、§6.1 托盘 | 托盘/快捷键显隐宠物，持久化并同步勾选态 |
| D-HOST-06 | §3.1、§5 | 新 key 持久化；损坏/丢失回退默认 |
| D-HOST-07 | §4.1、§5 | 显示器变更回退可见区 |
| D-DIR-01 | §1 S-E、§3.3 | 导演装配端口；业务类不 import 宠物 |
| D-DIR-02 | §4.2、§3.3 | 仅接入阶段 1-2 最小信号；阶段 3 信号不接 |
| D-DIR-03 | §4.4 | 优先级/互斥/冷却骨架；提醒最高 |
| D-DIR-04 | §2.1 `pet:intent`、§4.3、§6.1 PetChecklist | 弹出清单后勾选；复用 `TodoService.setStatus` |
| D-DIR-05 | §2.1 `pet:intent`、§4.3、§6.1 PetContextMenu | 隐藏/退出/新增可用；三项占位不报错 |
| D-DIR-06 | §4.1、§3.2 | 语义→状态 key 映射；缺失回退 idle；T-11 待核对 |
| D-DIR-07 | §4.1、§4.2 | 全部完成庆祝；新增打断；动作后回常态 |
| D-BUB-01 | §4.4、§6.1 PetBubble | 单气泡互斥/优先级/冷却 |
| D-BUB-02 | §4.2、§6.1 PetBubble | 四项文案由导演生成；无旧语义 |
| D-BUB-03 | §4.4、§2.4 | 提醒气泡最高优先级、不被覆盖、结束后恢复 |
| D-BUB-04 | §2.1 `settings:setPetBubbleMode`、§3.4 | always/occasional 偏好持久化 |
| D-RT-01 | §5 渲染入口、§6.1 | 新增 `pet` 入口，移除 `reminder` 入口 |
| D-RT-02 | §3.2、§6.1 petPackLoader | 内置 `default-fish`；损坏回退默认 |
| D-RT-03 | §2.1 `settings:setPetPack`、§3.4、§6.1 | 多包机制 + 偏好 + 设置页入口 |
| D-RT-04 | §6.2 | 渲染层不做权威位置计算 |
| D-RT-05 | §3.2、§4.1、§6.2 | 不新增状态/模型/动画；未定义回退 |
| D-LEG-01 | §6.1 WidgetRoot | 删除 `PetView/PetMascot/petView.ts` |
| D-LEG-02 | §2.3、§2.4、§3.5 | 收敛卡片控制器；移除 `widget:setForm`/`widget:form-changed` |
| D-LEG-03 | §3.1.1、§5 | 一次性迁移与清理；新增 `SettingRepository.delete` |
| D-LEG-04 | §2.4、§6.1 | 下线 ReminderWindow 全部文件/入口/通道 |
| D-LEG-05 | §2.4、§1 S-D | 提醒接 `director.onReminder`，保留系统通知 |
| D-LEG-06 | §6.1 AboutPage | 离线静态署名与许可 |
| D-API-01 | §2.1、§2.2、§2.4 | IPC 类型/白名单/校验/preload 同步 |
| D-API-02 | §2.1、§2.3、§3.4、§6.1 | SettingsDTO 扩展 + 设置页组 |
| D-API-03 | §3.1.1、§5 | `SettingRepository.delete(key)` 新增 |

---

## 9. TODO / 待确认项

| # | 待确认 | 影响契约 | 建议查证 | 当前占位/回退 |
|---|---|---|---|---|
| T-4 | dsh-pet 资产与配置格式（`config.json` 字段、素材格式、尺寸、动画衔接字段、物理默认参数） | §3.2 manifest、§5 物理参数、宠物尺寸 | 克隆 `PC2005-cloud/dsh-pet` 核对 | manifest 契约已定义，适配层映射；尺寸占位 96；物理参数集中常量 |
| T-11 | dsh-pet 现有状态/动画清单与五语义映射 | §4.1 映射、§3.2 `states` | 克隆后核对并回填 `default-fish/manifest.json` | 语义 key 固定 5 个，未定义回退 `idle` |
| T-3 | 休眠触发条件、互斥/冷却最终时长 | §4.4 冷却/展示时长 | 阶段 3 用户确认 | 本文骨架默认值，常量集中可调 |
| T-9 | 内置宠物素材打包体积 | §5 宠物包目录 | 克隆素材后测量 | 已确定走渲染层静态资源，`out/**` 打包 |
| T-7 | 命中区像素边界（alpha 掩码/矩形） | §4.5、§3.2 `hitRegion` | 与 T-4 一并核对 | 缺失回退整窗矩形 |
| T-8 | 宠物默认尺寸与 DPI 缩放策略 | §3.1 `size`、§3.2 `size`、§5 | 与 T-4 一并核对 | 占位 96，以 manifest 为准 |
