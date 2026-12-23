# Tasks — desktop-pet-subsystem

> 档位：Full ｜ design-mode：direct
> 依据：`design.md`（§9 实现义务清单）、`contracts.md`、`specs/**`、`proposal.md`。
> Scope：`weekly-report-notes`（fullstack 单仓，Electron 单机应用）；无 BSV/PSV/CSF、无 DDL、无页面网关/ET 配置。任务按「证据核对 → 数据/契约 → 主进程宿主/导演 → IPC/装配 → 旧链路清理 → 渲染层前端 → 测试与人工验证」组织，保持 AGENTS.md 五层边界。
> 实施仓库与组件角色：全部任务实施仓库均为 `weekly-report-notes`；主进程任务标注 `weekly-report-notes[BSV]`（本地业务/服务组件），渲染层任务标注 `weekly-report-notes[frontend]`。
> 依赖与执行顺序：任务按 Phase 顺序执行，后序 Phase 依赖前序 Phase 产出；Phase 0.1 为外部证据前置阻塞项，未完成前 3.1 物理常量、8.3 宠物包素材只可占位不得固化；Phase 8 前端任务执行前须先完成 9.3 的 E2E 用例清单与人工验证清单规范。
> 所有 `Trace:` 引用 `design.md §9` 的实现义务 ID；派生测试/配置 trace（D-TEST-*、D-CONFIG-*）在自检中说明来源。

---

## Phase 0：前置证据核对（外部依赖，阻塞部分固化）

> 实施仓库：`weekly-report-notes[BSV]`（主进程证据核对）。本 Phase 仅做核对与记录，不做确定性实现；结果回填后解除后续任务的占位状态。

- [x] 0.1 核对 dsh-pet 仓库资产、状态/动画清单与物理默认参数（T-4/T-11/T-7/T-8/T-9）
  - Trace: D-DIR-06, D-RT-02, D-HOST-04, D-RT-05
  - Design 来源：design.md §5.6、§5.7、§5.4、§15（T-4/T-11/T-7/T-8/T-9）
  - 操作：deferred（核对/阻塞后续固化，不写确定性实现）
  - 文件：无代码；证据记录到 `.ai-sdd/artifacts/changes/desktop-pet-subsystem/reports/weekly-report-notes/dsh-pet-evidence.md`
  - 编排：
    1. 拉取 `PC2005-cloud/dsh-pet`，记录 commit 与目录结构；
    2. 核对 `shared/physics.ts` 默认参数、`pet/<种类>-config.json` 字段、素材格式（如 webm VP9-alpha）与体积、状态/动画清单与动画衔接字段、命中区像素方案、默认宠物尺寸；
    3. 将差异与回填清单写入证据文档；未核对前不得凭空填写动画名或 dsh-pet 字段名。
  - 验收：
    - 证据文档记录源仓库 commit、文件路径、参数/字段清单与差异结论；
    - 明确列出需回填到 `src/main/pet/physics.ts` 常量与 `src/renderer/pet-packs/default-fish/manifest.json` 的项；
    - 若无法拉取仓库，在证据文档中标注阻塞项并保留占位回退（不伪造素材/字段）。

- [x] 0.2 确认阶段 3 参数（T-3）仅保留骨架默认值，不生成实现任务
  - Trace: D-DIR-03（deferred 部分）
  - Design 来源：design.md §5.6、§15（T-3）；contracts.md §4.4、§9
  - 操作：deferred
  - 文件：无
  - 编排：
    1. 确认本期只使用 `PetStateMachine`/`PetBubblePolicy` 中的骨架默认冷却/展示时长常量；
    2. 休眠态触发条件与最终参数留待阶段 3 的 change。
  - 验收：
    - tasks 中不存在休眠触发条件实现或最终时长调参任务；
    - 默认常量集中在约定文件并可后续替换。

---

## Phase 1：数据访问与持久化层（无 DDL）

> 实施仓库：`weekly-report-notes[BSV]`。本次变更不新增/修改数据库表或字段；不产出 `.sql` 文件。仅验证既有 `app_setting` 表复用、新增 `SettingRepository.delete` 与 `PetStateStore`。

- [x] 1.1 验证 `app_setting` 表与 `SettingRepository` 既有读写能力（无 DDL）
  - Trace: D-HOST-06, D-LEG-03
  - Design 来源：design.md §5.5、§10、§13
  - 操作：reuse-verify
  - 文件：`src/main/db/schema.ts:59-63`、`src/main/repositories/settingRepository.ts:44-48`
  - 编排：
    1. 确认 `app_setting(key,value,updated_at)` 表存在且 `SettingRepository.get/set` 可读写任意 key（`→ 复用已有接口：SettingRepository.get()/set()`）；
    2. 确认无需新增表/字段/索引，无 DDL 产物；
    3. 若发现结构缺失，立即在当前任务中记录阻塞并回退 design 讨论（不得私自改表）。
  - 验收：
    - 确认结论记录到 apply 阶段 review-notes；
    - `.ai-sdd/artifacts/changes/desktop-pet-subsystem/sql/` 无新增 DDL；
    - `app_setting` 读写断言可由 9.1 单测验证。

- [x] 1.2 新增 `SettingRepository.delete(key)` 方法
  - Trace: D-API-03, D-LEG-03, D-HOST-06
  - Design 来源：design.md §5.5、§13；contracts.md §3.1.1
  - 操作：add
  - 文件：`src/main/repositories/settingRepository.ts`
  - 编排：
    1. 在构造函数新增 prepared statement：`DELETE FROM app_setting WHERE key = ?`；
    2. 新增方法 `delete(key: string): number`，返回 `.changes`；
    3. 不改动既有 `deleteFiredBefore` 与其他方法。
  - 验收：
    - 存在该 key 时返回 1、不存在时返回 0；仅删除指定 key；
    - `npm run typecheck` 通过；
    - 被 1.3 与 9.1 使用。

- [x] 1.3 新增 `PetStateStore`（持久化 + 容错 + 一次性迁移）
  - Trace: D-HOST-06, D-LEG-03
  - Design 来源：design.md §5.5、§4 D4；contracts.md §3.1、§3.1.1
  - 操作：add
  - 文件：`src/main/pet/PetStateStore.ts`
  - 编排：
    1. 实现 `load(): PetSubsystemState`：读取 `app_setting['pet_subsystem_state']`，按 contracts §3.1 校验（version=1、instances 1..3、字段默认回退）；
    2. 新 key 不存在或解析失败时执行一次性迁移：读 `widget_pet_state` → `instances[0].position`，读 `widget_state.visible` → `instances[0].visible`；生成默认实例并写新 key（`migratedFromWidgetState:true`）；迁移成功后调用 `SettingRepository.delete('widget_pet_state')`；`widget_state` 保留不删；
    3. 迁移或解析异常：`logger.warn` 后回退默认状态，不删除旧 key、不触碰任何业务表、不阻塞启动；
    4. 实现 `save(state)` 写新 key（不写 `widget_state`）；暴露 `getState()`/`getInstance(id)`。
  - 验收：
    - 旧 key 存在时首次 load 完成迁移并删除 `widget_pet_state`、`widget_state` 仍存在；
    - 再次 load 不重复迁移（`migratedFromWidgetState` 或新 key 存在）；
    - 损坏 JSON 回退默认且不抛异常；无旧 key 时默认 1 只实例、默认包 `default-fish`、`bubbleMode:'always'`；
    - 字段与 contracts §3.1 完全一致。

---

## Phase 2：共享契约层（TypeScript 类型与 IPC 白名单）

> 实施仓库：`weekly-report-notes[BSV]`（共享契约层，主进程与渲染层共同引用）。

- [x] 2.1 更新 `src/shared/types.ts` 契约类型与白名单
  - Trace: D-API-01, D-API-02, D-RT-01, D-LEG-02
  - Design 来源：design.md §7、§9；contracts.md §2、§3.3、§3.4、§3.5、§4
  - 操作：modify
  - 文件：`src/shared/types.ts`、`src/main/services/broadcast.ts`
  - 编排：
    1. 新增类型：`PetSubsystemState`、`PetInstanceState`、`PetInstanceViewDTO`、`PetBubbleView`、`PetChecklistView`、`PetChecklistItem`、`PetSemanticState`、`BubbleType`、`PetIntentType`、`PetStateChangedPayload`、`PetPackOptionDTO`；
    2. `SettingsDTO` 新增 `petPackId`、`petBubbleMode`、`petPacks`；
    3. `IpcContract` 与 `IPC_CHANNELS` 新增：`pet:getSnapshot`、`pet:setIgnoreMouse`、`pet:drag`、`pet:intent`、`settings:setPetPack`、`settings:setPetBubbleMode`；`APP_EVENTS` 新增 `pet:state-changed`；
    4. 移除：`widget:setForm`（IpcContract/IPC_CHANNELS）、`widget:form-changed`（APP_EVENTS、WidgetFormChangedPayload）、`reminder:get`、`reminder:open`；移除 `WidgetForm`、`PET_FORM_SIZE`；`WidgetStateDTO` 移除 `form` 字段；
    5. `src/main/services/broadcast.ts` 的 `BroadcastEvent` 移除 `'widget:form-changed'`、加入 `'pet:state-changed'`（与 `APP_EVENTS` 及 `pet:state-changed` 广播一致）。
  - 验收：
    - `IPC_CHANNELS` 与 `IpcContract` key 一一对应；preload 白名单自动包含新增通道、拒绝已移除通道；
    - 字段名/类型/枚举与 contracts §2、§3.3、§3.4、§3.5、§4 逐项一致；
    - 与后续任务配合后 `npm run typecheck` 通过。

---

## Phase 3：主进程基础模块（宠物子系统）

> 实施仓库：`weekly-report-notes[BSV]`。

- [x] 3.1 新增 `PetPhysics` 纯函数模块
  - Trace: D-HOST-04, D-HOST-07
  - Design 来源：design.md §5.4、§5.2、§13；contracts.md §5 物理参数默认
  - 操作：add
  - 文件：`src/main/pet/physics.ts`
  - 编排：
    1. 将 `WidgetWindowController.resolvePetPosition` 的可见区回退语义迁移为 `resolveVisiblePosition(position, displays, primary, size)`（`→ 复用已有逻辑：src/main/windows/widgetWindow.ts:42-57`）；
    2. 实现 `step(state, dt, displays)`：速度积分、workArea 边界夹取、边缘反弹、跨屏显示器切换；提供 `clampToWorkArea`；
    3. 物理默认参数（摩擦/反弹系数/最大速度/跨屏阈值）集中为命名常量，按 0.1 核对结果回填（当前标注 `TODO(T-4)`）；
    4. 对 NaN/Infinity 输入返回安全值并归零速度。
  - 验收：
    - 纯函数、不直接依赖 Electron 运行时（可传入显示器数据做单测）；
    - 位置始终在任一可用 `workArea` 内；甩抛碰边反弹；显示器断开回退可见区；
    - 常量集中，无散落魔数。

- [x] 3.2 新增 `PetPackCatalog`（manifest 目录校验与默认回退）
  - Trace: D-RT-03, D-RT-02, D-DIR-06
  - Design 来源：design.md §5.1、§5.7、§5.2；contracts.md §3.2、§3.4
  - 操作：add
  - 文件：`src/main/pet/PetPackCatalog.ts`
  - 编排：
    1. 定位 `pet-packs` 目录：`path.join(__dirname, '../renderer/pet-packs')`（与 `loadRenderer` 相对位置一致）；
    2. 扫描子目录 `manifest.json`，按 contracts §3.2 校验必需字段，构造 `PetPackOptionDTO[]`；
    3. 暴露 `listPacks()`、`hasPack(id)`、`resolveDefault()`（`default-fish`）；缺目录/损坏时返回内置默认项；
    4. 不读取素材二进制、不依赖渲染层。
  - 验收：
    - 目录缺失或 manifest 损坏时仍返回 `default-fish` 默认项且不抛错；
    - 未知 packId 判定为不可用；
    - 与 8.3 的 `default-fish/manifest.json` 联调一致。

---

## Phase 4：主进程宠物窗口宿主

> 实施仓库：`weekly-report-notes[BSV]`。

- [x] 4.1 新增 `PetWindowController`
  - Trace: D-HOST-02, D-HOST-03, D-HOST-04, D-HOST-07
  - Design 来源：design.md §5.2、§5.3、§5.4；contracts.md §2.1、§4.5
  - 操作：add
  - 文件：`src/main/pet/PetWindowController.ts`
  - 编排：
    1. 创建 `BrowserWindow`：`frame:false, transparent:true, backgroundColor:'#00000000', skipTaskbar:true, alwaysOnTop:true(screen-saver), focusable:false, resizable:false, show:false`，preload/contextIsolation/sandbox 与现有窗口一致（`→ 复用模式：src/main/windows/widgetWindow.ts:165-198`）；加载 `pet.html?instanceId=<id>`（沿用 `loadRenderer` 模式）；
    2. 创建后默认 `win.setIgnoreMouseEvents(true, { forward: true })`；提供 `setIgnoreMouse(ignore)`、`setBounds`/`getPosition`/`isVisible`/`showInactive`/`hide`/`destroy`；
    3. 实现 `handleDrag({phase, screenX, screenY})`：start 记录起点，move 用 `PetPhysics`/边界夹取更新 bounds，end 估算速度并交由 Manager 启动甩抛步进；
    4. 监听 `closed` 清理；接收外部调用回退可见区；异常捕获不抛到主循环。
  - 验收：
    - 窗口透明无边框、恒置顶、不抢焦点；
    - `setIgnoreMouse(true/false)` 正确调用 `win.setIgnoreMouseEvents(..., {forward:true})`；
    - 拖拽后窗口位于 workArea 内；关闭/销毁后可安全重建；
    - 单实例异常不影响主进程与其他窗口。

- [x] 4.2 新增 `PetWindowManager`
  - Trace: D-HOST-01, D-HOST-05, D-HOST-06, D-HOST-07, D-RT-04
  - Design 来源：design.md §5.1、§5.2、§5.5；contracts.md §3.1、§2.1
  - 操作：add
  - 文件：`src/main/pet/PetWindowManager.ts`
  - 编排：
    1. 构造注入 `PetStateStore`、`PetWindowController` 工厂、广播函数（复用 `createEventBus` 广播能力）、日志；
    2. `init()`：`store.load()` → 确保至少 1 只、最多 3 只实例 → 逐实例创建窗口（按 `visible` 决定 `showInactive` 或隐藏，位置来自迁移/默认）；
    3. `addInstance()`：`instances.length < 3` 时新增实例、创建窗口并持久化，否则返回 `{accepted:false}`；`hide(instanceId)`/`show`/`hideAll`/`showAll`/`toggleVisibility`（任一可见→全部隐藏；全部隐藏→全部显示），每次变化持久化并调用 `onVisibilityChange(anyVisible)`；
    4. `getSnapshot(instanceId)` 返回该实例 `PetInstanceViewDTO`；`broadcastState(instanceId, viewState)` 经 `pet:state-changed` 推送；`canAddPet` 按上限计算；
    5. 位置变更防抖持久化（拖拽结束/物理落位后置 `pendingPersist`，`setTimeout` 合并写库）；
    6. 监听 `screen` 的 `display-removed`、`display-metrics-changed` → 逐实例调用 `resolveVisiblePosition` 更新 bounds 并持久化；
    7. 甩抛步进定时器：仅对活跃物理实例运行，静止即停止。
  - 验收：
    - 默认 1 只；连续新增到 3 只后再新增返回 false；隐藏/恢复与 `onVisibilityChange` 同步；
    - 位置/显隐/实例变更均持久化到 `pet_subsystem_state`，不写 `widget_state`；
    - 多实例互不影响；显示器断开后实例仍在可见屏内。

---

## Phase 5：宠物导演（唯一双向翻译层）

> 实施仓库：`weekly-report-notes[BSV]`。

- [x] 5.1 新增 `PetStateMachine`
  - Trace: D-DIR-03, D-BUB-01
  - Design 来源：design.md §5.6 D/E、§3 D6；contracts.md §4.4
  - 操作：add
  - 文件：`src/main/pet/director/PetStateMachine.ts`
  - 编排：
    1. 定义优先级常量（reminder 100 / feedback 80 / todoChange 60 / idleRandom 20）与骨架冷却默认（contracts §4.4，集中常量）；
    2. 实现 `acquire(state, priority, opts)`、`release(state)`、`tryAcquireLower(...)`：提醒锁定期间拒绝/排队低优先级；单槽互斥；
    3. 实现 `deriveBaseState(signals)`（hasOpen→focus，否则 idle）与 `canEmit(bubbleType, now)` 冷却判定；
    4. 提供 `isLocked()`、`current()`。
  - 验收：
    - 单测覆盖：提醒锁定不被待办变化/待机覆盖、互斥单槽、冷却期内拒绝、celebrate 结束后回常规态；
    - 默认参数为可调常量，无散落魔数。

- [x] 5.2 新增 `PetBubblePolicy`
  - Trace: D-BUB-01, D-BUB-02, D-BUB-03, D-BUB-04, D-DIR-02, D-DIR-07
  - Design 来源：design.md §5.6 A/B/C、§3 D7；contracts.md §4.2、§4.4
  - 操作：add
  - 文件：`src/main/pet/director/PetBubblePolicy.ts`
  - 编排：
    1. 实现五项文案生成：`buildTodoCountBubble(todayOpenCount)`、`buildNoTodoBubble()`、`buildAddFeedback()`、`buildCompleteFeedback()`、`buildOverdueBubble(earliestOverdue)`；
    2. 实现 `buildReminderBubble(payload: ReminderPayloadDTO)`（基于 `todayNew/openItems` 生成提醒文案，priority=100）；
    3. 实现 `decide(event, signals, mode, now)`：结合 `bubbleMode: 'always'|'occasional'`、冷却与 `PetStateMachine` 优先级/互斥决定是否产出 `PetBubbleView {id,type,text,priority}`；
    4. 文案只表达待办语义，禁止余额/Token/DSH 会话/Agent 会话状态等词。
  - 验收：
    - 单测覆盖五项文案（含空/多条逾期、无待办、新增/完成、提醒）；
    - 冷却期内同类型不重复；`occasional` 模式非每次都产出；提醒气泡优先级为 100；
    - 文案字符串断言不含禁用旧语义。

- [x] 5.3 新增 `PetDirector` 核心（端口 + 信号 + 提醒）
  - Trace: D-DIR-01, D-DIR-02, D-DIR-06, D-DIR-07, D-BUB-03
  - Design 来源：design.md §5.6 A/B/C/E、§5.7；contracts.md §3.3、§4.1、§4.2
  - 操作：add
  - 文件：`src/main/pet/director/PetDirector.ts`
  - 编排：
    1. 定义端口接口：`PetSignalPort { listOpen(): TodoDTO[]; listOpenBefore(date:string): TodoDTO[] }`、`PetBusinessPort { setTodoStatus(id:string, completed:boolean): TodoDTO; listOpen(): TodoDTO[] }`、`quit: () => void`；生产实现由组合根用 `TodoRepository.listAll('open')`、`listOpenBefore(today)` 与 `TodoService.setStatus` 提供（`→ 复用已有接口：TodoRepository.listAll()/listOpenBefore()、TodoService.setStatus()`）；
    2. `onTodoChanged(payload)`：根据 `reason` 触发 `recompute(feedback?)`；`recompute()` 计算 `hasOpen`、`todayOpenCount`、`earliestOverdue`，经 `PetStateMachine` 推导语义态与 `PetBubblePolicy` 生成气泡，调用 `PetWindowManager.broadcastState` 推送；
    3. `onReminder(payload)`：`StateMachine.acquire('reminder',100)` → `BubblePolicy.buildReminderBubble(payload)` → 推送 alert 状态与气泡；到展示时长后 `release` 并 `recompute()` 恢复；
    4. `mapSemanticToPackState(semantic, manifest)`：五语义态映射到 manifest 状态 key，未定义/缺失回退 `idle`；动画名由 manifest 驱动，不硬编码（待 0.1 回填）；
    5. 不注册阶段 3 信号（周汇总/休眠等），不相信任何未接入事件。
  - 验收：
    - 文件不 import `TodoService`/`TodoRepository` 实现类或宠物渲染层（仅端口与共享类型/DTO）；
    - 提醒锁定期间 `recompute` 不覆盖提醒，结束后按最新 open 集合恢复；
    - 庆祝触发：勾选完成后 `open` 为空且本次为完成 → `celebrate`；新增待办打断庆祝回 `focus`；celebrate 结束回 `idle`；
    - 语义映射缺失回退 `idle`。

- [x] 5.4 实现 `PetDirector.handleIntent`
  - Trace: D-DIR-04, D-DIR-05, D-DIR-07
  - Design 来源：design.md §5.6 D；contracts.md §2.1、§4.3
  - 操作：add
  - 文件：`src/main/pet/director/PetDirector.ts`
  - 编排：
    1. `left-click`：`PetSignalPort.listOpen()` → 取前 5 条（常量）生成 `PetChecklistView {items,totalOpenCount,truncated}` 并 `broadcastState`；无 open 时清理 checklist 并返回 `{accepted:false}`；
    2. `toggle-todo`：校验 `todoId` → `PetBusinessPort.setTodoStatus(todoId, nextCompleted)`（`→ 复用已有接口：TodoService.setStatus()`）；`ERR_NOT_FOUND_001` 等业务异常返回 `{accepted:false}` 不崩溃；状态更新由 `onTodoChanged` 回流；
    3. `menu-hide-pet` → `PetWindowManager.hide(instanceId)`；`menu-add-pet` → `PetWindowManager.addInstance()`；`menu-quit` → 调用注入 `quit` 回调（复用组合根 `confirmAndQuit`）；`menu-placeholder` → `{accepted:false}` 且不产生副作用；
    4. `dismiss-checklist` → 清除该实例 checklist 并广播。
  - 验收：
    - 清单仅含 `open` 项、按 `todoDate` 升序，`truncated`/`totalOpenCount` 正确；
    - 点击项后以正确 `id/completed` 调用业务端口，且待办列表状态一致（mock 断言）；
    - 占位项/无待办左键无副作用、无异常；隐藏/新增/退出动作生效。

---

## Phase 6：IPC 接入与组合根装配

> 实施仓库：`weekly-report-notes[BSV]`。

- [x] 6.1 新增 `src/main/ipc/channels/pet.ts` 并在 `register.ts` 注册
  - Trace: D-API-01, D-HOST-01, D-HOST-02, D-HOST-03, D-HOST-04, D-DIR-04
  - Design 来源：design.md §7.1、§7.4；contracts.md §2.1
  - 操作：add
  - 文件：`src/main/ipc/channels/pet.ts`、`src/main/ipc/register.ts`、`src/main/ipc/channels/widget.ts`
  - 编排：
    1. 新增 `registerPetChannels({manager, director})`：注册 `pet:getSnapshot`（validatePetSnapshot → manager.getSnapshot）、`pet:setIgnoreMouse`（validatePetSetIgnoreMouse → manager/controller）、`pet:drag`（validatePetDrag → controller.handleDrag）、`pet:intent`（validatePetIntent → director.handleIntent），全部经 `handle()` 包装信封；
    2. 在 `register.ts` 的 `registerIpc` 注入并调用 `registerPetChannels`；`src/main/ipc/channels/widget.ts` 移除 `setForm` 依赖与 `widget:setForm` handler 注册、`validateSetForm`/`WidgetForm` import，`register.ts` 去掉 `setForm` 委托；
  - 验收：
    - 四个通道按 contracts §2.1 入参/出参/错误码工作：校验失败 `ERR_VALIDATION_001`、未知实例 `ERR_NOT_FOUND_001`；
    - `settings`/`reminder`/`widget` 通道注册与 6.2/7.5/7.1 一致；
    - preload `window.desktop.invoke` 可调通。

- [x] 6.2 扩展 settings 通道（宠物包/气泡模式配置）
  - Trace: D-API-02, D-RT-03, D-BUB-04
  - Design 来源：design.md §7.1、§7.2；contracts.md §2.1、§2.3、§3.4
  - 操作：modify
  - 文件：`src/main/ipc/channels/settings.ts`、`src/main/ipc/register.ts`
  - 编排：
    1. `SettingsChannelDeps` 新增 `setPetPack(packId)`、`setPetBubbleMode(mode)`、及 `getSettings` 返回中补 `petPackId/petBubbleMode/petPacks`；
    2. 注册 `settings:setPetPack`（validatePetPack → 校验 `PetPackCatalog.hasPack`，写 `pet_subsystem_state.activePackId`）、`settings:setPetBubbleMode`（validatePetBubbleMode → 写 `bubbleMode`）；写入后通知导演/宠物包刷新；
    3. 未知 packId 抛 `AppError(ERR_VALIDATION_001)`；`settings:get` 缺省返回默认值。
  - 验收：
    - `settings:get` 返回新增三字段且默认值正确；
    - 两个 set 通道按 contracts §2.1 返回/报错；持久化写入 `pet_subsystem_state` 而非 `widget_state`；
    - 切换后重启读回一致。

- [x] 6.3 校验器 `validate.ts` 增补
  - Trace: D-API-01, D-API-02
  - Design 来源：design.md §7.4；contracts.md §2.1
  - 操作：modify
  - 文件：`src/main/ipc/validate.ts`
  - 编排：
    1. 复用既有 `asObject`/`requireString`/`requireBoolean` 等辅助（`src/main/ipc/validate.ts:1-150`）；
    2. 新增 `validatePetSnapshot`、`validatePetSetIgnoreMouse`、`validatePetDrag`（phase 枚举、screenX/Y 有限数）、`validatePetIntent`（type 枚举、toggle-todo 必带 todoId）、`validatePetPack`、`validatePetBubbleMode`；
    3. 移除 `WidgetForm` import 与 `validateSetForm`（`src/main/ipc/validate.ts:14,178-180`）；非法输入统一抛 `AppError(ERROR_CODES.VALIDATION_001, ...)`。
  - 验收：
    - 每种非法输入均有校验失败测试点（9.1/9.3 覆盖）；
    - 合法输入透传字段类型正确；
    - `npm run typecheck` 通过。

- [x] 6.4 组合根 `src/main/index.ts` 装配与接线调整
  - Trace: D-DIR-01, D-LEG-04, D-LEG-05, D-HOST-05, D-API-02
  - Design 来源：design.md §4、§5.1、§5.6、§3 D5/D9/D10；contracts.md §7
  - 操作：modify
  - 文件：`src/main/index.ts`
  - 编排：
    1. 移除 `ReminderWindowController` 的 import/实例化/`reminderWindow.open()`（含 registerIpc `reminder.open`、tray `openReminder`、scheduler notify 内调用，按 6.1/7.5/7.6 协同）；
    2. 创建 `PetStateStore`、`PetPackCatalog`、`PetWindowController` 工厂、`PetWindowManager`、`PetDirector`；`PetSignalPort`/`PetBusinessPort` 使用 `TodoRepository.listAll('open')`、`listOpenBefore(today)`、`TodoService.setStatus` 实现（`→ 复用已有接口：TodoRepository.listAll()/listOpenBefore()、TodoService.setStatus()`）；订阅 `eventBus` 的 `todo:changed` 仅转给 `director.onTodoChanged`；
    3. `scheduler` 的 `notify` 回调改为 `director.onReminder(payload)` + 保留 `notifier.show(payload)`（不再打开提醒小窗）；
    4. `shortcutManager` 的 `onTrigger` 改为 `petWindowManager.toggleVisibility()`（保留 `widget_shortcut` 配置与 `settings:setWidgetShortcut`）；
    5. 装配 `registerIpc` 的 pet/settings/card 依赖；tray deps 增加宠物显隐回调、移除 `openReminder`；初始化顺序：宠物状态 load/迁移 → 创建宠物窗口 → 卡片 `restoreOnStartup`；
    6. 保持单实例锁、`before-quit` 清理（停止物理定时器/调度器）、原退出确认语义。
  - 验收：
    - 启动后宠物按配置显示、旧配置完成迁移；卡片窗口仍恢复；
    - 提醒触发只产生宠物气泡 + 系统通知，无提醒小窗；
    - 托盘/快捷键可显隐宠物；`npm run typecheck` 通过；无 `ReminderWindow`/`reminderWindow` 引用残留。

---

## Phase 7：旧链路清理与迁移

> 实施仓库：`weekly-report-notes[BSV]`（主进程）与 `weekly-report-notes[frontend]`（渲染层清理项按任务文件路径区分）。

- [x] 7.1 收敛 `WidgetWindowController` 为桌面卡片控制器
  - Trace: D-LEG-02, D-LEG-03
  - Design 来源：design.md §3 D12、§1.2、§9；contracts.md §3.5
  - 操作：modify
  - 文件：`src/main/windows/widgetWindow.ts`
  - 编排：
    1. 移除 `WidgetForm`/`PET_FORM_SIZE` import，移除 `form`、`petPosition`、`loadPetPosition`、`persistPet`、`currentPetPosition`、`setForm`、`toggleForm`、`activateCard` 及 `applyFormGeometry`/`browserWindow`/`show`/`applyState` 中的 pet 分支；
    2. `browserWindow`/`applyFormGeometry`/`show`/`hide`/`applyState` 仅保留卡片语义（尺寸/最小最大宽/不透明度/置顶/显隐/位置持久化到 `widget_state`）；
    3. `resolvePetPosition` 迁移到 `src/main/pet/physics.ts`（3.1）；本文件若仍需可见区回退，改为从 physics 导入或仅保留卡片 clamp（不得复制第二份实现）；
    4. `restoreOnStartup()` 改为按卡片 `visible` 以 `showInactive` 恢复；彻底移除对 `widget_pet_state` 的读写。
  - 验收：
    - 卡片窗口显示/隐藏/位置/宽度/不透明度/置顶与改动前一致；
    - 代码中无 `form === 'pet'`、无 `widget_pet_state` 读写、无 `setForm/toggleForm`；
    - 单元测试 `widgetWindow.spec.ts` 适配后通过（9.2）。

- [x] 7.2 删除旧宠物渲染与指针状态机
  - Trace: D-LEG-01
  - Design 来源：design.md §3 D12、§9
  - 操作：modify（删除）
  - 文件：`src/renderer/PetView.vue`、`src/renderer/components/PetMascot.vue`、`src/shared/petView.ts`、`tests/unit/petView.spec.ts`
  - 编排：
    1. 删除上述三文件与对应单测（新宠物交互不复用旧指针状态机）；
    2. 全局检索确认无残留 import/引用（`WidgetRoot.vue` 由 7.3 处理）；
    3. 不在新宠物代码复用 `resolvePetVisual` 等旧两态视觉函数。
  - 验收：
    - 项目内无上述文件引用；`npm run typecheck` 无缺失模块错误；
    - 旧宠物组件不再被渲染。

- [x] 7.3 `WidgetRoot.vue` 收敛为仅卡片
  - Trace: D-LEG-01, D-LEG-02
  - Design 来源：design.md §3 D12、§6.1；contracts.md §6.1
  - 操作：modify
  - 文件：`src/renderer/WidgetRoot.vue`
  - 编排：
    1. 移除 `PetView` import、`form` ref、`getWidgetState().form` 读取、`widget:form-changed` 订阅及相关未用 import；
    2. 直接渲染 `<WidgetApp />`；保留 `widget.html`/`widget.ts` 入口不变。
  - 验收：
    - 卡片窗口正常渲染与操作；无 `widget:form-changed` 订阅；
    - `npm run typecheck` 通过。

- [x] 7.4 下线 ReminderWindow 文件与 Vite 渲染入口
  - Trace: D-LEG-04, D-RT-01
  - Design 来源：design.md §3 D9、§9；contracts.md §2.4、§5
  - 操作：modify（删除）
  - 文件：`src/main/windows/reminderWindow.ts`、`src/renderer/ReminderApp.vue`、`src/renderer/reminder.html`、`src/renderer/reminder.ts`、`electron.vite.config.ts`
  - 编排：
    1. 删除 `ReminderWindowController` 与渲染层 ReminderApp/reminder.html/reminder.ts；
    2. `electron.vite.config.ts` 移除 `reminder` 输入（`pet` 输入见 8.1）；
    3. 检索并清理对已删除文件的 import（`index.ts` 见 6.4）。
  - 验收：
    - 构建输出无 `reminder.html`；项目内无 ReminderWindow 引用；
    - `npm run build` 可生成（配合 8.1 的 pet 输入）。

- [x] 7.5 清理 reminder IPC 与渲染层 API（保留规则通道）
  - Trace: D-LEG-04, D-API-01
  - Design 来源：design.md §7.2、§9；contracts.md §2.4
  - 操作：modify
  - 文件：`src/main/ipc/channels/reminder.ts`、`src/renderer/api/desktop.ts`
  - 编排：
    1. `registerReminderChannels` 仅保留 `reminder:listRules`、`reminder:saveRule`、`reminder:deleteRule`；移除 `reminder:get`、`reminder:open` 及不再需要的 `open`/`payloads` 依赖参数（`ReminderPayloadService` 仍供 scheduler 使用，不做删除）；
    2. `settings.ts` 相关 IPC 保持不变（`settings:quit` 等）；
    3. `desktop.ts` 移除 `getReminder`/`openReminder`（`setForm` 在 8.8 移除）。
  - 验收：
    - 提醒规则列表/保存/删除功能可用；`reminder:get`/`reminder:open` 通道不存在；
    - 渲染层无调用已移除通道。

- [x] 7.6 托盘菜单调整（宠物显隐项 + 移除提醒小窗）
  - Trace: D-HOST-05, D-LEG-04
  - Design 来源：design.md §4、§5.2、§3 D9；contracts.md §2.4
  - 操作：modify
  - 文件：`src/main/system/tray.ts`
  - 编排：
    1. `TrayDeps` 移除 `openReminder`，新增宠物显隐回调 `getPetVisible`/`togglePetVisible`（并保留卡片 `getWidgetVisible`/`toggleWidget`）；
    2. 菜单新增「显示桌面宠物」checkbox，初始勾选由 `getPetVisible()` 决定，显隐变化经 `onVisibilityChange` 同步（`refreshPetVisibility`）；
    3. 移除「打开提醒小窗」菜单项；保留「打开主窗口」「手动生成当周汇总」「显示桌面组件」「开机自启」「退出」。
  - 验收：
    - 托盘可隐藏/恢复宠物并同步勾选态；
    - 无提醒小窗入口；卡片显隐项仍可用。

- [x] 7.7 渲染主窗口侧边栏清理提醒小窗入口
  - Trace: D-LEG-04
  - Design 来源：design.md §1.2、§6.1；contracts.md §2.4
  - 操作：modify
  - 文件：`src/renderer/components/AppLayout.vue`
  - 编排：
    1. 移除 `.reminder-link` 按钮与 `openReminder()` 函数及相关未用 import；
    2. 保留 `showWidget()`（桌面卡片入口）；关于页入口在 8.10 增加。
  - 验收：
    - 侧边栏无提醒小窗按钮；卡片入口仍可用；`npm run typecheck` 通过。

- [x] 7.8 收敛 `WidgetApp.vue`：移除「收起为浮标」入口与 `collapseToPet()`
  - Trace: D-LEG-02, D-LEG-01
  - Design 来源：design.md §3 D12、§6.1；证据 `src/renderer/WidgetApp.vue:14,391-396`
  - 操作：modify
  - 文件：`src/renderer/WidgetApp.vue`
  - 编排：
    1. 移除标题栏「收起为浮标」按钮（`@click="collapseToPet"`）与 `collapseToPet()` 函数（原调用 `api.setForm('pet')`）；
    2. 保留卡片其余功能（新增/编辑/勾选/隐藏组件/打开主窗口/退出/不透明度/置顶）；清理相关未用样式/变量；
    3. 检索确认 `api.setForm` 在渲染层无引用。
  - 验收：
    - 卡片窗口不再出现"收起为浮标"入口，旧形态入口不可达；
    - 卡片既有操作不回归；`npm run typecheck` 通过且无 `setForm` 调用残留。

---

## Phase 8：渲染层前端（frontend-pc：Vue 3）

> 实施仓库：`weekly-report-notes[frontend]`。

> 技术栈锁定：Vue `^3.5.47`、vue-router `^4.6.5`、TypeScript `^5.9.3`、electron-vite `^6.0.0`（`package.json:20-35`）。前端源码根 `src/renderer/`。

- [x] 8.1 更新 `electron.vite.config.ts` 渲染入口（新增 pet、移除 reminder）
  - Trace: D-RT-01, D-LEG-04
  - Design 来源：design.md §3 D1、§6.1、§9；contracts.md §5
  - 操作：modify
  - 文件：`electron.vite.config.ts`
  - 编排：
    1. `renderer.build.rollupOptions.input` 新增 `pet: resolve(__dirname, 'src/renderer/pet.html')`；
    2. 确认 `reminder` 输入已移除（与 7.4 同一文件，执行时合并改动）。
  - 验收：
    - `npm run build` 产出 `out/renderer/pet.html` 及资源；无 `reminder` 入口输出。

- [x] 8.2 新增宠物渲染入口与 `PetApp.vue`
  - Trace: D-RT-01, D-HOST-02
  - Design 来源：design.md §6.1、§5.2；contracts.md §6.1、§2.1
  - 操作：add
  - 文件：`src/renderer/pet.html`、`src/renderer/pet.ts`、`src/renderer/pet/PetApp.vue`
  - 编排：
    1. `pet.html` 提供 `#app` 挂载点，`pet.ts` 创建并挂载 `PetApp`；
    2. `PetApp.vue` 从 `location.search` 解析 `instanceId`；`onMounted` 调 `api.getPetSnapshot({instanceId})`，订阅 `pet:state-changed` 并按 `instanceId` 过滤；
    3. 组织子组件：`PetStage`（动画/命中/手势）、`PetBubble`、`PetChecklist`、`PetContextMenu`；维护本地视图状态（snapshot + 事件更新）；
    4. `onUnmounted` 取消订阅，避免泄漏。
  - 验收：
    - 加载 `pet.html?instanceId=pet-1` 可渲染并能接收状态事件；
    - 未知 instanceId 时降级为只读界面且不崩溃；订阅可正确销毁。

- [x] 8.3 宠物包加载器与 `default-fish` manifest（依赖 0.1 证据）
  - Trace: D-RT-02, D-RT-03, D-RT-05, D-DIR-06
  - Design 来源：design.md §5.7、§6.2、§3 D11；contracts.md §3.2、§3.3
  - 操作：add（素材字段依 0.1 回填，缺失时使用占位且不伪造 dsh-pet 文件）
  - 文件：`src/renderer/pet/petPackLoader.ts`、`src/renderer/pet-packs/default-fish/manifest.json`、`src/renderer/pet-packs/default-fish/assets/`（素材来自 0.1 核对）
  - 编排：
    1. 实现 `loadPack(packId)`：按相对路径加载 `pet-packs/<packId>/manifest.json` 并按 contracts §3.2 校验（id/name/version/defaultState/size/hitRegion/states）；
    2. 校验失败或加载失败回退 `default-fish`；默认仍失败返回 `null` 由 Stage 显示占位，不崩溃；
    3. 实现 `resolveAnimation(stateKey)` 与动画链 `next` 衔接；
    4. 建立 `default-fish/manifest.json`（按 contracts §3.2 结构；实际动画 id/素材由 0.1 回填，未回填前 `states` 以 `idle` 占位并标注 TODO）。
  - 验收：
    - manifest 缺失/损坏时回退默认且不崩溃；未定义 stateKey 回退 `defaultState`；
    - 不新增模型/动画素材；`manifest.json` 结构符合契约；
    - 加载路径在开发/生产构建下均可解析（`out/renderer/pet-packs/...`）。

- [x] 8.4 实现 `PetStage.vue`（命中、手势、动画与物理表现同步）
  - Trace: D-HOST-03, D-HOST-04, D-RT-04, D-RT-05
  - Design 来源：design.md §5.3、§6.2、§6.3、§9；contracts.md §4.5、§6.1
  - 操作：add
  - 文件：`src/renderer/pet/PetStage.vue`
  - 编排：
    1. 依 manifest 播放当前 `animationKey` 对应动画（`<video>`/canvas 按 0.1 确认的素材格式；缺失走占位），播放结束按 manifest `next`/循环兜底；
    2. `pointermove` 用 `hitRegion`（坐标乘 `devicePixelRatio`）判定命中；命中状态翻转时调用 `api.setPetIgnoreMouse({instanceId, ignore: !hit})`；
    3. 手势：`pointerdown` 右键打开菜单；左键记录起点，位移 > 4px 进入拖拽（发 `pet:drag` start/move/end），未拖动抬起发 `pet:intent {type:'left-click'}`；
    4. 收到 `PetInstanceViewDTO.position` 仅作表现提示，不写回位置、不做权威计算。
  - 验收：
    - 透明区点击穿透，实体区命中并可交互；碰撞/拖拽窗口始终在可见区；
    - 左键单击触发清单、右键打开菜单；无本地权威位置计算与写回；
    - 动画缺素材时不崩溃。

- [x] 8.5 实现 `PetBubble.vue`
  - Trace: D-BUB-01, D-BUB-02, D-DIR-07
  - Design 来源：design.md §6.1、§3 D7；contracts.md §6.1、§4.2
  - 操作：add
  - 文件：`src/renderer/pet/PetBubble.vue`
  - 编排：
    1. 接收 `bubble: PetBubbleView | null` prop；
    2. 仅渲染 `bubble.text`，按 `bubble.type` 应用样式（`reminder` 高亮、其他常规）；
    3. `bubble` 为 `null` 时不渲染；不拼接业务文案、不消费业务 store。
  - 验收：
    - 正确展示导演下发文案与类型样式；空值不渲染；
    - 组件内无余额/Token/DSH 会话等旧语义字符串。

- [x] 8.6 实现 `PetChecklist.vue`
  - Trace: D-DIR-04
  - Design 来源：design.md §6.1、§6.3；contracts.md §4.3、§6.1
  - 操作：add
  - 文件：`src/renderer/pet/PetChecklist.vue`
  - 编排：
    1. 接收 `checklist: PetChecklistView | null`；为空不渲染；
    2. 列表项展示 `content`、`todoDate`、`overdue` 标记；点击项调用 `api.petIntent({instanceId, type:'toggle-todo', todoId})`；
    3. `truncated` 为 true 时展示"打开主窗口查看全部"提示；
    4. Esc 或点击空白调用 `api.petIntent({instanceId, type:'dismiss-checklist'})`。
  - 验收：
    - 点击项发送正确 `todoId` 意图；空清单不显示；truncated 提示正确；
    - 键盘 Esc 可关闭，不触发业务错误。

- [x] 8.7 实现 `PetContextMenu.vue`
  - Trace: D-DIR-05
  - Design 来源：design.md §6.1、§6.3；contracts.md §4.3、§6.1
  - 操作：add
  - 文件：`src/renderer/pet/PetContextMenu.vue`
  - 编排：
    1. 渲染菜单项：查看待办/新增待办/提醒设置（占位）、新增宠物、隐藏宠物、退出；
    2. 占位项发 `menu-placeholder`；隐藏发 `menu-hide-pet`；退出发 `menu-quit`；新增发 `menu-add-pet`（仅在 `canAddPet` 时可用或保留发送由主进程判定）；
    3. 点击外部/Esc 关闭菜单。
  - 验收：
    - 隐藏/退出/新增触发对应意图；占位项不报错、不改数据；
    - `canAddPet=false` 时新增项禁用或主进程返回 `accepted:false` 且无异常。

- [x] 8.8 更新渲染层 API 封装 `desktop.ts`
  - Trace: D-API-01, D-LEG-02, D-LEG-04
  - Design 来源：design.md §6.4、§7；contracts.md §6.1
  - 操作：modify
  - 文件：`src/renderer/api/desktop.ts`
  - 编排：
    1. 新增：`getPetSnapshot`、`setPetIgnoreMouse`、`petDrag`、`petIntent`、`setPetPack`、`setPetBubbleMode`；
    2. 移除：`getReminder`、`openReminder`、`setForm`；导入类型更新（移除 `WidgetForm`）；
    3. 保留卡片 `getWidgetState/setWidgetState/openMainWindow` 与其余业务方法。
  - 验收：
    - 所有方法入参/出参与 `IpcContract` 一致；无已移除通道调用；
    - `npm run typecheck` 通过。

- [x] 8.9 设置页新增「桌面宠物」组
  - Trace: D-API-02, D-RT-03, D-BUB-04, D-HOST-05
  - Design 来源：design.md §6.1、§3 D10/D11；contracts.md §3.4、§6.1
  - 操作：modify
  - 文件：`src/renderer/pages/SettingsPage.vue`（及 `src/renderer/stores/useSettings.ts` 如需同步字段）
  - 编排：
    1. 新增「桌面宠物」设置组：宠物包下拉（来源 `settings.petPacks` / 当前 `petPackId`，变更调 `setPetPack`）；气泡模式切换（`always`/`occasional`，调 `setPetBubbleMode`）；
    2. 现有快捷键区域文案改为"显示/隐藏桌面宠物"，复用现有 `widgetShortcut` 录制/清除逻辑与存储键（不改 `settings:setWidgetShortcut`）；
    3. 保存失败经 `toast.error` 提示，成功状态以接口返回为准。
  - 验收：
    - 三项均可展示并持久化；刷新/重启读回一致；
    - 快捷键录制/清除不回归；不存在新增快捷键配置项。

- [x] 8.10 新增关于页与导航入口
  - Trace: D-LEG-06, D-LEG-04
  - Design 来源：design.md §3 D12、§6.1；contracts.md §6.1
  - 操作：add（Effective 文件含 modify）
  - 文件：`src/renderer/pages/AboutPage.vue`、`src/renderer/router.ts`、`src/renderer/components/AppLayout.vue`
  - 编排：
    1. 新增 `AboutPage.vue`：静态展示 dsh-pet 署名与许可（代码 MIT；素材禁止商用、二创公开渠道需署名），离线可见；
    2. `router.ts` 增加 `{ path: '/about', name: 'about', component: AboutPage, meta: { title: '关于' } }`；
    3. `AppLayout.vue` 侧边栏增加「关于」入口（7.7 已移除提醒小窗按钮）。
  - 验收：
    - `#/about` 可访问并展示完整署名/许可；无网络依赖；
    - 侧边栏导航正常；`npm run typecheck` 通过。

- [x] 8.11 卡片窗口与改动回归验证
  - Trace: D-LEG-02, D-HOST-05
  - Design 来源：design.md §3 D12、§6.1
  - 操作：verify
  - 文件：检查 `src/renderer/WidgetApp.vue`、`src/main/windows/widgetWindow.ts`（不改代码）
  - 编排：
    1. 验证卡片窗口显示/隐藏、拖拽/位置、宽度、不透明度、置顶可用；
    2. 验证 `widget:getState/setState/openMain` 与托盘「显示桌面组件」正常；
    3. 检索确认无 `form` 字段与 `widget:setForm` 调用残留。
  - 验收：
    - 卡片功能与改动前一致；无旧形态入口；主窗口侧边栏「桌面组件」入口可用。

---

## Phase 9：测试与验证资产

> 实施仓库：`weekly-report-notes[BSV]`（纯模块单测与测试资产）。按 project-profile paths：E2E 用例清单 `.ai-sdd/artifacts/changes/desktop-pet-subsystem/e2e/`（change 级）、测试用例与人工验证 `.ai-sdd/artifacts/changes/desktop-pet-subsystem/test-cases/weekly-report-notes/`、测试数据 `.../test-data/weekly-report-notes/`、runner `.../runners/weekly-report-notes/`、报告 `.../reports/weekly-report-notes/`。
> 单元测试源码因 `vitest.config.ts` 的 `include` 仅包含 `tests/**/*.spec.ts`，本 change 的纯模块单测落 `tests/unit/`（长期回归；人工确认点：由用户确认保留为仓库回归测试）。

- [x] 9.1 新增宠物子系统单元测试（纯模块，Vitest）
  - Trace: D-HOST-04, D-HOST-06, D-DIR-03, D-BUB-02, D-RT-02
  - Design 来源：design.md §5.4、§5.5、§5.6、§5.7、§9；contracts.md §3.1、§4.4、§4.5
  - 操作：test
  - 文件：`tests/unit/petPhysics.spec.ts`、`tests/unit/petStateMachine.spec.ts`、`tests/unit/petBubblePolicy.spec.ts`、`tests/unit/petStateStore.spec.ts`、`tests/unit/petPackManifest.spec.ts`、`tests/unit/petDirector.spec.ts`、`tests/unit/petValidate.spec.ts`；用例清单 `.../test-cases/weekly-report-notes/unit-cases.md`
  - 编排：
    1. `petPhysics`：拖拽 clamp、甩抛/反弹不越出 workArea、跨屏、显示器断开回退；
    2. `petStateMachine`：提醒锁定不被覆盖、互斥单槽、冷却期拒绝、celebrate 结束回常规；
    3. `petBubblePolicy`：五项文案（含无待办/多条逾期/提醒）、occasional/always、冷却、禁用旧语义字符串断言；
    4. `petStateStore`：新 key 解析、旧 key 迁移并删除 `widget_pet_state`、保留 `widget_state`、损坏回退默认、重复迁移幂等（mock `SettingRepository`）；
    5. `petPackManifest`：结构校验、损坏回退默认、未定义 state 回退 `defaultState`；
    6. `petDirector`：mock `PetSignalPort`/`PetBusinessPort`/`PetWindowManager` 验证 `onReminder` 锁定与恢复、`recompute` 反馈/庆祝、`handleIntent`（left-click 清单、toggle-todo 调用参数、menu-placeholder 无副作用、无待办安全返回）；
    7. `petValidate`：六个校验器合法透传与非法输入（缺字段/枚举/非有限数）抛 `ERR_VALIDATION_001`。
  - 验收：
    - `npm test` 全绿；覆盖正常/边界/异常路径；
    - 不使用真实 Electron/文件系统副作用（最小 mock）；
    - 用例清单与测试报告落盘到约定 artifacts 路径。

- [x] 9.2 适配/移除旧单元测试
  - Trace: D-LEG-01, D-LEG-02
  - Design 来源：design.md §3 D12；tests 现状 `tests/unit/petView.spec.ts`、`tests/unit/widgetWindow.spec.ts`
  - 操作：test
  - 文件：`tests/unit/petView.spec.ts`（删除）、`tests/unit/widgetWindow.spec.ts`（修改）
  - 编排：
    1. 删除 `tests/unit/petView.spec.ts`（随 `src/shared/petView.ts` 移除）；
    2. 更新 `widgetWindow.spec.ts`：移除 pet 形态相关断言/用例（含 `setForm`/`toggleForm` 与 `widget:setForm` 用例，`tests/unit/widgetWindow.spec.ts:173-189,350-378`），保留卡片窗口的宽度/置顶/显隐/位置/不透明度测试；
    3. 将 `resolvePetPosition` 相关用例（`tests/unit/widgetWindow.spec.ts:364-379`）迁移到 `petPhysics.spec.ts`（不保留重复实现）。
  - 验收：
    - `npm test` 无引用已删除模块的失败；卡片回归用例保留且通过。

- [x] 9.3 编写 E2E 用例清单规范与人工验证清单
  - Trace: D-TEST-02（派生自 D-HOST-03/04/05/06、D-BUB-03/04、D-DIR-04/05、D-LEG-04/06）
  - Design 来源：design.md §6、§11、§15；contracts.md §6
  - 操作：test/config（仅规范与清单，**不**自动生成 E2E 脚本或执行任务）
  - 文件：`.ai-sdd/artifacts/changes/desktop-pet-subsystem/e2e/e2e-cases.md`、`.ai-sdd/artifacts/changes/desktop-pet-subsystem/test-cases/weekly-report-notes/manual-validation.md`
  - 编排：
    1. 按 `openspec/config.yaml` tasks 规则字段编写 E2E 用例清单：ID、用例名称、所属产品、所属模块、用例等级、用例类型、前提条件、用例步骤、预期结果、关联需求、自动化覆盖、是否 UI 用例、是否冒烟用例、创建/更新时间；
    2. 覆盖场景：透明区穿透/实体命中、拖拽/甩抛/边缘反弹/多屏 DPI、隐藏后托盘与快捷键恢复、重启与配置迁移/损坏回退、提醒气泡最高优先级且不弹小窗、气泡常驻/偶发与冷却、左键清单勾选与全部完成庆祝、右键菜单隐藏/退出/新增可用且三项占位不报错、多开上限 3、桌面卡片保留、关于页离线署名；
    3. 编写人工验证清单（可操作步骤与预期），标注需真实多显示器/DPI 环境项；
    4. 默认只产出规范与模板，不新增自动化 E2E 脚本/执行任务。
  - 验收：
    - E2E 用例清单字段齐全、落盘在 `paths.e2e_directory`；
    - 人工验证清单覆盖全部 spec Scenario 对应场景；
    - 无自动 E2E 执行/脚本任务。

- [x] 9.4 类型检查、单测执行与报告
  - Trace: D-TEST-03（派生测试工程任务）
  - Design 来源：design.md §9、任务规则
  - 操作：test
  - 文件：报告落 `.ai-sdd/artifacts/changes/desktop-pet-subsystem/reports/weekly-report-notes/unit-test-report.md`
  - 编排：
    1. 运行 `npm run typecheck`；
    2. 运行 `npm test`；
    3. 将命令结果、失败/跳过项、待确认项写入测试报告；未通过项修复或明确记录为阻塞。
  - 验收：
    - 两项命令有执行记录；报告落盘；未解决项与 0.1/0.2 待确认项一致。

---

## Phase 10：人工配置 / 确认（仅提示，不生成配置 SQL 或模板）

> 实施仓库：`weekly-report-notes[BSV]`（人工确认，无代码改动）。本次不涉及页面网关、BSV/CSF、ET 等人工配置项；仅需人工确认许可文案。

- [ ] 10.1 人工确认 dsh-pet 署名与素材许可文案
  - Trace: D-CONFIG-01（派生自 D-LEG-06、D-RT-02）
  - Design 来源：design.md §3 D11/D12、§9；contracts.md §6.1
  - 操作：config（人类确认）
  - 文件：`src/renderer/pages/AboutPage.vue`（文案来源）
  - 编排：
    1. 依据 `PC2005-cloud/dsh-pet` 实际许可信息复核关于页文案（代码 MIT；素材禁止商用、二创公开渠道需署名）与署名主体；
    2. 核对打包内置素材清单，确认无不允许分发的资源；
    3. 仅人工确认，不生成配置 SQL、配置模板或数据库字段。
  - 验收：
    - 关于页文案与素材清单经用户确认；
    - 无需任何配置项写入数据库或网关。

- [x] 10.2 确认阶段 3 参数（T-3）本期不实现
  - Trace: D-DIR-03（deferred 部分）
  - Design 来源：design.md §15（T-3）；contracts.md §9
  - 操作：deferred
  - 文件：无
  - 编排：
    1. 确认本期不实现休眠触发条件与最终冷却/时长调参；
    2. 记录骨架默认值所在文件（`PetStateMachine.ts`、`PetBubblePolicy.ts`）供阶段 3 调整。
  - 验收：
    - tasks 中无阶段 3 行为实现任务；
    - 默认常量集中可替换。
