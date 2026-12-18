# 系统设计 — 快捷键唤出置顶 / 宠物常驻置顶与重设计 / 待办提醒规则灵活配置 / 品牌图标（shortcut-pet-reminder-redesign）

> 档位：Full ｜ design-mode：direct
> 变更：`shortcut-pet-reminder-redesign`（在 `weekly-todo-reminder`、`desktop-widget`、`desktop-widget-pet` 三个既有未归档变更之上的增量改造）
> 上游：`proposal.md` + `specs/widget-shortcut|desktop-pet|reminder-schedule-config|app-icon-branding/spec.md`（需求分身产出，非代拟）
> 关联基线：三个既有变更（不重写、不归档）；当前代码已包含其实现
> 代码证据基线：2026-12-18 对 `weekly-report-notes` 仓库（`./`，fullstack，GitNexus repo `weekly-report-notes`）实读（主进程 / preload / Vue 渲染层 / IPC / SQLite / 资源 / 测试）
> 契约：Full 档，接口契约见同目录 [contracts.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/contracts.md)
> 置信度约定：高＝源码实读或 specs/上下文直接支撑；中＝有依据但需 apply 复核；低＝TODO

---

## 1. Context

### 1.1 背景

当前应用已具备待办记录、工作日提醒、周汇总、桌面组件（浮标/卡片双形态）、全局唤出快捷键与设置页快捷键录制能力。本次用户提出四组增量诉求（见 [proposal.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/proposal.md)）：

1. 唤出快捷键配置体验完善（冲突/失败提示、恢复默认、录制引导、当前生效展示），且按下后“隐藏/宠物 → 展开卡片并置顶聚焦；卡片 → 收起回宠物”。
2. 桌面宠物形态实时置顶（`screen-saver` 级别、不抢焦点、不占任务栏），并重设计视觉形象 + 至少一种轻量互动。
3. 待办提醒规则灵活配置（适用星期多选、生效时间段、提醒时点可增删、启停/删除），调度按规则判定；周汇总维持周五 16:30 固定。
4. 以 `todo` 手写体为主元素的品牌 logo，产出 16/24/32/48/64/128/256 多尺寸 Windows exe 图标，并同步托盘与窗口图标。

本设计只做增量改造，不重写既有变更制品与主流程。

### 1.2 当前状态（代码证据）

| # | 现状 | 证据 |
|---|------|------|
| 1 | `WidgetWindowController` 单窗口双形态；`form` 为内存态、启动恒 `pet`；`widget_state` 持久化 `x/y/width/opacity/visible/pinned`，`widget_pet_state` 持久化浮标坐标 | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) |
| 2 | 缺陷 D1：`toggleForm()` 在隐藏态仅 `show(true)`（不切 `card`），在可见宠物态调用 `setForm('card')`；`setForm('card')` 按 `state.pinned` 设置置顶并以 `showInactive()` 收尾；展开未强制置顶、未聚焦 | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L371-L424)、[diagnosis-report.md](file:///d:/utils/周报便签/.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md) |
| 3 | 缺陷 D2：宠物形态在 `browserWindow()` 创建、`applyFormGeometry()`、`setForm('pet')` 三条路径均显式 `setAlwaysOnTop(false)`；宠物态下 `pinned` 补丁被 `!isPet` 跳过 | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L180-L192)、[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L240-L260)、[diagnosis-report.md](file:///d:/utils/周报便签/.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md) |
| 4 | 窗口创建已含 `frame:false`、`transparent:true`、`skipTaskbar:true`；`move`/`resize` 持久化、`minimize`/`hide` 自动恢复（Win+D 保持可见）；启动 `restoreOnStartup()` 恒 `pet` 且 `show(false)` 不抢焦点 | [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) |
| 5 | 快捷键注册内联于 `src/main/index.ts`：默认 `CommandOrControl+Alt+W`，配置键 `widget_shortcut`，当前 `applyWidgetShortcut()` 先注销旧键再注册新键，失败时旧键已被注销；启动注册失败仅日志；`getSettings()` 返回配置值而非实际生效值 | [index.ts](file:///d:/utils/周报便签/src/main/index.ts)、[settings.ts](file:///d:/utils/周报便签/src/main/ipc/channels/settings.ts)、[useSettings.ts](file:///d:/utils/周报便签/src/renderer/stores/useSettings.ts) |
| 6 | 设置页已有“唤出快捷键”录制/修改/清除与基础组合键解析（`acceleratorFromEvent`）；无修饰键时静默忽略、无格式提示；无“恢复默认”按钮；无注册失败的内联提示（仅 Toast） | [SettingsPage.vue](file:///d:/utils/周报便签/src/renderer/pages/SettingsPage.vue) |
| 7 | 提醒配置表 `reminder_setting(id, kind, fire_time, weekday_scope, enabled)`，种子 3 行：`reminder_1130`/`reminder_1630`（`MON_FRI`）、`summary_fri_1630`（`FRI`）；schema_version=1 | [schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts)、[seed.ts](file:///d:/utils/周报便签/src/main/db/seed.ts)、[migrate.ts](file:///d:/utils/周报便签/src/main/db/migrate.ts) |
| 8 | 调度纯判定 `planTick()`：`inScope()` 仅认 `MON_FRI`/`FRI`；`isNonWorkday` 前置排除周末与节假日（导致自定义周末星期无法生效）；幂等键 `fired:<date>:<time>` 与 `fired:<date>:summary`；每 20s tick、恢复不补发 | [schedulerLogic.ts](file:///d:/utils/周报便签/src/main/services/schedulerLogic.ts)、[schedulerService.ts](file:///d:/utils/周报便签/src/main/services/schedulerService.ts) |
| 9 | `HolidayService.isNonWorkday(date) = isWeekend(date) || holidaySet.has(date)`；无单独“法定节假日”判定方法 | [holidayService.ts](file:///d:/utils/周报便签/src/main/services/holidayService.ts) |
| 10 | 设置页“提醒时间”为静态文本 `11:30` / `16:30`，文案声明口径固定；提醒总开关 `reminders_enabled` 同时控制提醒与周五汇总 | [SettingsPage.vue](file:///d:/utils/周报便签/src/renderer/pages/SettingsPage.vue)、[index.ts](file:///d:/utils/周报便签/src/main/index.ts) |
| 11 | 设置仓储 `SettingRepository` 提供 `app_setting` 读写、`deleteFiredBefore`（按 `substr(key,7,10)` 清理 60 天前 `fired:` 键）、`listReminderSettings()` | [settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts) |
| 12 | IPC 基建：`types.ts` 集中 `IpcContract`/`IPC_CHANNELS`/`APP_EVENTS`；`handle(channel, validate, fn)` 统一信封；preload 白名单自动生效；`validate.ts` 集中校验器 | [types.ts](file:///d:/utils/周报便签/src/shared/types.ts)、[handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts)、[preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts)、[validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts) |
| 13 | 桌面宠物视图 `PetView.vue` 当前为 `todo` 字样 + 状态小圆点，指针状态机 `createPetPointerTracker`（4px 阈值区分拖拽/单击）与 `hasOpenTodos` 派生，订阅 `todo:changed` | [PetView.vue](file:///d:/utils/周报便签/src/renderer/PetView.vue)、[petView.ts](file:///d:/utils/周报便签/src/shared/petView.ts) |
| 14 | 品牌资源仅 `resources/icon.ico`（旧深蓝圆角方块）；`electron-builder.yml` 引用 `win.icon: resources/icon.ico` 并通过 `extraResources` 复制到安装包 `resources/icon.ico`；托盘 `createTray()` 用 `nativeImage.createFromPath(resourcePath('icon.ico'))`；主窗口 `createMainWindow()` 未显式设置 `icon` | [electron-builder.yml](file:///d:/utils/周报便签/electron-builder.yml)、[tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts)、[mainWindow.ts](file:///d:/utils/周报便签/src/main/windows/mainWindow.ts)、[resources.ts](file:///d:/utils/周报便签/src/main/utils/resources.ts) |
| 15 | 渲染层 CSP：`default-src 'self'; img-src 'self' data:`，不得引入外链资源；现有组件均本地 SFC/CSS | [index.html](file:///d:/utils/周报便签/src/renderer/index.html)、[widget.html](file:///d:/utils/周报便签/src/renderer/widget.html) |
| 16 | 技术栈锁定：Electron ^45.6.2、Vue ^3.5.47、vue-router ^4.6.5、better-sqlite3 ^13.2.0、electron-vite ^6.0.0、vitest ^5.1.2、TypeScript ^5.9.3 | [package.json](file:///d:/utils/周报便签/package.json) |
| 17 | 现有单测（vitest，`tests/unit/*.spec.ts`）：`schedulerTick.spec.ts`、`widgetWindow.spec.ts`、`petView.spec.ts` 等；Fake `BrowserWindow` 的 `setAlwaysOnTop/show/showInactive` 为空实现，未断言置顶与焦点 | [schedulerTick.spec.ts](file:///d:/utils/周报便签/tests/unit/schedulerTick.spec.ts)、[widgetWindow.spec.ts](file:///d:/utils/周报便签/tests/unit/widgetWindow.spec.ts)、[petView.spec.ts](file:///d:/utils/周报便签/tests/unit/petView.spec.ts) |

### 1.3 约束与来源

| 约束 | 内容 | 来源 |
|------|------|------|
| C-1 | 宠物形态 `alwaysOnTop` 恒为 true，级别 `screen-saver`；不抢占焦点、沿用 `skipTaskbar` | 补充设计约束 #1、`desktop-pet/spec.md` |
| C-2 | 快捷键：隐藏或宠物态 → 展开为 card 并置顶聚焦；card 态 → 收起回 pet；单击宠物仍可展开 | 补充设计约束 #2、`widget-shortcut/spec.md` |
| C-3 | 提醒规则复用 `reminder_setting` 表；`weekday_scope` 扩展为数字集合（1=Mon…7=Sun）并兼容 `MON_FRI`→1-5、`FRI`→5；时间段字段名由设计定；旧种子继续可用 | 补充设计约束 #3 |
| C-4 | 产出多尺寸 `resources/icon.ico`（16/24/32/48/64/128/256），同步核对托盘/窗口图标 | 补充设计约束 #4、`app-icon-branding/spec.md` |
| C-5 | 用户显式勾选星期优先（选周六即周六生效）；法定节假日默认仍不提醒 | 补充设计约束 #5、`reminder-schedule-config/spec.md` |
| C-6 | 运行期零网络；宠物与图标素材全部本地打包，不留存外链 | 补充设计约束 #6、`desktop-pet/spec.md`、`app-icon-branding/spec.md` |
| C-7 | 不重写/不归档 `weekly-todo-reminder`、`desktop-widget`、`desktop-widget-pet` 既有制品 | 补充设计约束 #7 |
| C-8 | 提醒触发沿用“当前分钟命中且幂等键未消费、错过不补发”模式 | 补充设计约束 #8 |
| C-9 | 周汇总保持周五 16:30 固定，不提供自由修改入口 | proposal #5、`reminder-schedule-config/spec.md` |
| C-10 | 宠物素材仅使用明确可商用/可再分发许可素材或自绘原创，不使用奶龙、DeepSeek 二创等 IP 风险素材；随仓库留存许可/来源说明 | `desktop-pet/spec.md`、proposal #3 |
| C-11 | 待办新增/编辑/完成/删除、周汇总、托盘、开机自启、形态切换与位置持久化、零网络等既有能力保持不变 | proposal §What Changes / §Out of Scope |
| C-12 | 技术栈版本沿用既有锁定：Electron ^45.6.2、Vue ^3.5.47、vue-router ^4.6.5、better-sqlite3 ^13.2.0、electron-vite ^6.0.0、vitest ^5.1.2、TS ^5.9.3 | `package.json`、proposal 约束 |
| C-13 | 渲染层 CSP `default-src 'self'; img-src 'self' data:`，不得引入外链/远程资源 | `index.html`、`widget.html` |
| C-14 | 本变更为单机 Electron 应用，无 HTTP/CSF/PSV 服务层；对外“接口”= 渲染层↔主进程 IPC 通道与主进程→渲染层事件 | `project-profile.yaml`、既有架构 |
| C-15 | `openspec/config.yaml` 全局证据规则：禁止编造接口/字段/枚举；未确认项显式标 TODO | `openspec/config.yaml` |

---

## 2. Goals / Non-Goals

### Goals（设计层）

- G1 让快捷键配置“可录制、可清除、可恢复默认、有明确失败与格式提示、始终展示当前生效值”，且注册失败绝不丢失旧快捷键（D-SHK-01 / D-SHK-02 / D-UI-01 / D-UI-02）。
- G2 让快捷键唤出语义闭环：隐藏或宠物态按下 → 卡片展开、`screen-saver` 置顶、聚焦到最前；卡片态按下 → 收起回宠物；展开置顶不依赖持久化 `pinned`（D-WIN-01 / D-WIN-02）。
- G3 让宠物形态在任何显示路径上恒为 `screen-saver` 置顶、不抢输入焦点、不占任务栏；替换为原创可辨识的新视觉并具备轻量互动（D-WIN-03 / D-WIN-04 / D-UI-05 / D-DOC-01）。
- G4 让待办提醒规则支持“适用星期多选 + 生效时间段 + 提醒时点增删 + 启停/删除”，数据兼容旧值，调度判定满足星期优先/节假日排除/时段约束/每规则幂等/同时点聚合单次通知（D-DB-01 / D-DB-02 / D-DAO-01 / D-SVC-01 / D-SVC-02 / D-SCH-01 / D-SCH-02 / D-IPC-01 / D-IPC-02 / D-UI-03 / D-UI-04）。
- G5 交付 `todo` 手写体品牌 logo 矢量源与 7 尺寸 `icon.ico`，并统一安装包、托盘与主窗口/任务栏图标，资源全部本地打包（D-RES-01 / D-RES-02）。
- G6 以单元测试 + 人工验证清单覆盖关键语义与系统层能力，零新增运行期外部依赖与零网络（D-TEST-01/02/03、D-E2E-01、D-DEC-01）。

### Non-Goals

- 不新增独立“快捷键设置”页面（以设置页现有录制能力为基线）。
- 不做喂食/养成/升级宠物玩法；不做宠物心情系统与持久化状态。
- 不做周汇总规则的自由配置（保持周五 16:30 固定）。
- 不引入任何第三方角色素材（奶龙、DeepSeek 二创等）或在线素材；不新增运行时网络请求。
- 不重写既有待办/周汇总/提醒触达/组件卡片本体/托盘/开机自启逻辑；不归档既有变更。
- 不改 `PET_FORM_SIZE=56`（除非后续视觉验收明确要求，另行变更窗口尺寸与位置回退）。
- 不新增 npm 运行时依赖；图标生成脚本仅作为构建期工具，优先复用既有 Electron 依赖。

---

## 3. Decisions

### D1 · 快捷键注册由独立 `WidgetShortcutManager` 承担，采用“先注册新键、成功后再注销旧键”

- **决策**：在 `src/main/system/widgetShortcut.ts` 新增 `WidgetShortcutManager`，封装 `init()` / `apply(accelerator)` / `getConfigured()` / `isRegistered()`；`apply` 规则：
  1. `accelerator === ''` → 注销当前活动键、持久化空串、`active=null`，返回 `{accelerator:'', registered:true}`。
  2. `accelerator === active` → 直接成功返回。
  3. 否则先尝试 `globalShortcut.register(accelerator, onTrigger)`：失败或抛异常 → 不注销旧键、不写配置，返回 `{accelerator: active ?? '', registered:false}`；成功 → 注销旧键（如有）→ 持久化新值 → `active=accelerator`，返回 `{accelerator, registered:true}`。
  4. 初始化 `init()`：读取配置（缺省 `CommandOrControl+Alt+W`）；配置为空则不注册；非空则尝试注册，失败记 `logger.warn` 并保持 `active=null`。
- **理由**：`globalShortcut.register` 冲突时返回 false/抛错，而现状先注销旧键会让旧快捷键在失败后失效（证据 §1.2 #5）；先注册新键再注销旧键可原子地保留旧键，直接满足 `widget-shortcut` “原已生效快捷键继续有效”。抽成类可注入假的 `register/unregister` 做单测，避免逻辑埋在 `index.ts` 闭包里。
- **替代方案**：① 保持 `index.ts` 内联函数仅调整顺序 —— 不可单元测试且 `index.ts` 继续膨胀；② 失败后回滚重新注册旧键 —— 中间存在旧键短暂失效窗口，且回滚也可能失败。均拒绝。
- **证据**：§1.2 #5、#6；[index.ts](file:///d:/utils/周报便签/src/main/index.ts) 中 `applyWidgetShortcut`；`widget-shortcut/spec.md` “快捷键注册失败提示与恢复默认”。
- **实现义务**：`D-SHK-01`、`D-SHK-02`、`D-UI-02`、`D-TEST-02`。

### D2 · 快捷键唤出语义用显式三态动作表达，置顶与聚焦仅作用于“唤出卡片”

- **决策**：`WidgetWindowController` 暴露 `toggleForm()`（快捷键入口）按三态执行：
  - 隐藏（无论内存 `form` 为何）→ 切/保持 `card`，执行“唤出卡片”：窗约束切到卡片、置顶 `screen-saver`、`show()` + `focus()`、置 `visible=true`、广播 `widget:form-changed`。
  - 可见且 `form==='pet'` → 切换到 `card`，同样执行“唤出卡片”。
  - 可见且 `form==='card'` → 切回 `pet`（宠物恒置顶、`showInactive()` 不抢焦点）。
- 为 `setForm(form, opts?: { forceTop?: boolean; focus?: boolean })` 增加可选选项（IPC 通道 `widget:setForm` 仍只传 `form`，默认 `forceTop=false, focus=false`，保持点击展开语义不变）；切换收尾按 `focus ? (show+focus) : showInactive()` 分流。
- **理由**：现状 `toggleForm()` 对隐藏态复用 `show(true)`（不切 `card`）且 `setForm('card')` 以 `showInactive()` 收尾，无法满足 `widget-shortcut` 的“隐藏/宠物→card、置顶、聚焦”与“card→pet”（证据 §1.2 #2、诊断 D1）。用选项区分“快捷键唤出（激活）”与“渲染层点击切换（不抢焦点）”，避免全局改变既有单击行为。
- **替代方案**：① 把 `widget:setForm` 一律改为 `focus` —— 单击宠物/卡片收起会抢焦点、影响用户输入，退化体验；② 新增独立 IPC `widget:summon` —— 快捷键入口在主进程直调，无需 IPC，新增通道无收益。均拒绝。
- **证据**：§1.2 #2；[diagnosis-report.md](file:///d:/utils/周报便签/.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md) §二；`widget-shortcut/spec.md` 全部 Scenario。
- **实现义务**：`D-WIN-01`、`D-WIN-02`、`D-TEST-02`。

### D3 · 宠物形态恒 `screen-saver` 置顶、不抢焦点；卡片“唤出置顶”与用户 `pinned` 偏好解耦

- **决策**：
  - 宠物形态：无论创建、`applyFormGeometry()`、`setForm('pet')`、`restoreOnStartup()` 还是从卡片收起，均执行 `setAlwaysOnTop(true, 'screen-saver')`；宠物态任何显示路径均用 `showInactive()`（`show(focus=true)` 若当前为 pet 也降级为 `showInactive()`）；`skipTaskbar:true` 保持。
  - 卡片唤出置顶：内存字段 `summonedTop: boolean`；`toggleForm()` 唤出卡片时 `summonedTop=true` 并 `setAlwaysOnTop(true,'screen-saver')`；`hide()` 与 `setForm('pet')` 重置 `summonedTop=false`；用户在卡片内手动切换 `pinned`（`applyState({pinned})`）时清除 `summonedTop` 并按 `state.pinned` 生效（`true→screen-saver / false→normal`）；`state.pinned` 仍作为卡片手动固定偏好持久化，不被唤出动作改写。
  - `persist()` 不落 `summonedTop`；`pinned` 补丁仅在卡片态生效（宠物态忽略，保持宠物恒置顶）。
- **理由**：现状所有宠物路径 `setAlwaysOnTop(false)` 是确定性缺陷（诊断 D2）；把 `summonedTop` 设为内存态可满足“展开即置顶不依赖 `pinned`”，同时不污染用户手动固定偏好。宠物 `showInactive` + `skipTaskbar` 同时满足“实时最前且不抢焦点、不占任务栏”（C-1）。
- **替代方案**：① 唤出卡片直接把 `state.pinned` 置 true 并持久化 —— 覆盖用户手动偏好，违背“不依赖此前手动固定”的解耦语义；② 宠物用普通 `alwaysOnTop` 级别 —— 无法覆盖 Win+D/部分最大化窗口，补充设计约束 #1 已指定 `screen-saver`。均拒绝。
- **证据**：§1.2 #3、#4；[diagnosis-report.md](file:///d:/utils/周报便签/.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md) §三；补充设计约束 #1；`desktop-pet/spec.md`。
- **实现义务**：`D-WIN-02`、`D-WIN-03`、`D-WIN-04`、`D-TEST-02`。

### D4 · 桌面宠物视觉采用自绘原创内联 SVG 吉祥物 + CSS 轻量互动，不使用第三方素材

- **决策**：
  - 新增 `src/renderer/components/PetMascot.vue`：内联原创 SVG（“便签小精灵”形象：白色便签身体、手写黑墨眼睛/表情、胸前 `todo` 小字、右下状态点），在 56×56 内完整呈现，矢量缩放适配 100%–200% DPI。
  - 状态区分：`hasOpen=true` → 活跃表情 + 高亮状态点/角标（未完成数量）；`hasOpen=false` → 放松表情 + 灰色状态点，随 `todo:changed` 实时更新（复用 `hasOpenTodos` 与 `todo:list {filter:'open'}`）。
  - 轻量互动：CSS `:hover` 触发轻微上浮+手部摆动/眨眼；指针按下（`pointerdown`）触发轻微压缩反馈；`prefers-reduced-motion: reduce` 时关闭动画。不改变待办数据。
  - `PetView.vue` 保留 `createPetPointerTracker` 拖拽/单击状态机、位置持久化与单击 `api.setForm('card')`；在 `PetMascot` 外层加 `aria-label`；无任何外部图片/网络请求（内联 SVG 不受 CSP 外链影响）。
  - 素材来源与许可说明落 `resources/ASSETS-LICENSE.md`：明确宠物形象与品牌 logo 均为**自绘原创**（随项目自有许可发布，不使用任何第三方角色）。
- **理由**：spec 要求“重新设计的视觉形象 + 至少一种轻量互动 + 明确可商用许可/原创 + 本地打包零网络”（C-6/C-10）。内联 SVG 无额外二进制资源、无许可风险、清晰适配 DPI，且 56×56 窗口内即可呈现完整反馈（不扩窗、不影响位置回退逻辑）。
- **替代方案**：① 下载开源位图（PNG/WebP） —— 引入许可核验、体积与分辨率适配成本，且仍可能被质疑 IP；② 序列帧 Lottie/GIF —— 增加包体与渲染开销；③ 扩大宠物窗口显示气泡 —— 需同步改 `PET_FORM_SIZE`、位置回退与托盘行为，超出本次收敛范围。均拒绝。
- **证据**：§1.2 #13、#15；`desktop-pet/spec.md` “视觉重设计 / 轻量互动”；补充设计约束 #6；原型方向 [prototype/README.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/prototype/README.md)。
- **实现义务**：`D-UI-05`、`D-DOC-01`、`D-TEST-03`。

### D5 · 提醒规则数据模型：复用 `reminder_setting` 单表扩展，`weekday_scope` 规范为数字 CSV，新增 `fire_times`/`start_time`/`end_time`

- **决策**：保持 `reminder_setting` 表名与既有 5 列；schema v2 新增 3 列：
  - `fire_times TEXT NOT NULL DEFAULT '[]'`：JSON 字符串数组，元素为 `HH:mm`，去重升序；`kind='reminder'` 使用；`kind='summary'` 固定 `[]`（继续使用旧列 `fire_time='16:30'`）。
  - `start_time TEXT NOT NULL DEFAULT '00:00'`、`end_time TEXT NOT NULL DEFAULT '23:59'`：`HH:mm`，生效时间段闭区间 `[start_time, end_time]`，要求 `end_time > start_time`。
  - `weekday_scope`：规范为数字 CSV（`1=周一…7=周日`，升序去重，如 `1,2,3,4,5`）；读取层兼容旧值 `MON_FRI`（→1-5）、`FRI`（→5）。
  - 旧列 `fire_time`：`kind='summary'` 继续使用；`kind='reminder'` 作为兼容镜像写 `fire_times[0] ?? ''`（不参与新调度读取）。
  - schema v2 迁移 SQL 完成 `ALTER TABLE`、`weekday_scope` 旧值改写、`kind='reminder'` 的 `fire_times` 由 `fire_time` 回填（见 §6.11）；`seed()` 默认三行更新为新列值（周一至周五 11:30、16:30；周五汇总固定）。
- **理由**：补充设计约束 #3 明确要求复用 `reminder_setting` 并最小化改动；单表扩展避免新建表与双写。用 `fire_times` JSON 数组支撑“单规则多时点、可增删”（`reminder-schedule-config` 的“删除某规则的全部提醒时点”场景需允许空数组），同时保留 `fire_time` 以满足 `NOT NULL` 与周汇总旧读取。数字 CSV 比 JSON 更易在 SQL/日志中检索，且旧值可通过解析函数兼容。
- **替代方案**：① 新建 `reminder_rule` + `reminder_rule_time` 两表 —— 规范化更纯，但违背“复用 `reminder_setting`”约束且迁移面更大；② 每时点一行（一规则拆多行） —— 无法表达“同一规则的星期/时段/启停共享”与“删除某规则全部时点”，UI 与调度语义割裂；③ `fire_times` 逗号分隔字符串 —— 与 `weekday_scope` 类似的轻量格式，但数组语义不够显式，JSON 更直观且校验简单。均拒绝。
- **证据**：§1.2 #7、#8、#11；补充设计约束 #3、#8；`reminder-schedule-config/spec.md` “配置项与默认规则 / 配置界面与校验”。
- **实现义务**：`D-DB-01`、`D-DB-02`、`D-DAO-01`、`D-TEST-01`。

### D6 · 提醒规则 CRUD 分层：`SettingRepository` 扩展 + `ReminderRuleService` + 新增 3 个 IPC 通道

- **决策**：
  - 数据访问：`SettingRepository` 新增 `listReminderRuleRows()`（`kind='reminder'`，按最早时点/`fire_time`、`id` 升序）、`getReminderSetting(id)`、`insertReminderRule(row)`、`updateReminderRule(row)`、`deleteReminderRule(id)`；行类型 `ReminderSettingRow` 增加 `fire_times`、`start_time`、`end_time`。
  - 服务：新增 `src/main/services/reminderRuleService.ts`：`list()`、`save(input)`、`delete(id)`；`save` 调用共享校验（D8），`id` 缺省生成 `randomUUID()`（`node:crypto`，与 `TodoService` 一致），写入前规范化 `weekdays` 升序与 `fireTimes` 升序去重，同步旧列 `fire_time = fireTimes[0] ?? ''`、`weekday_scope = serializeWeekdays(weekdays)`、`fire_times = JSON.stringify(fireTimes)`；更新不存在 `id` 抛 `ERR_NOT_FOUND_001`（消息“提醒规则不存在”）。
  - IPC：`reminder:listRules`（`undefined → ReminderRuleDTO[]`）、`reminder:saveRule`（`{id?, weekdays, startTime, endTime, fireTimes, enabled} → ReminderRuleDTO`）、`reminder:deleteRule`（`{id} → {id, deleted:true}`）；通道注册于 `src/main/ipc/channels/reminder.ts`，`validate.ts` 增加形状校验器，`register.ts` 注入。
  - 不新增应用广播事件：调度每 20s 从 DB 读取最新规则；设置页在自身保存/删除后重新拉取；单窗口消费无跨窗同步需求。
- **理由**：与既有 `TodoService` + `TodoRepository` + `channels/todo.ts` 模式一致（证据 §1.2 #12），服务层承载校验与 ID 生成，通道层只做校验与委托。复用 `SettingRepository` 避免新增仓储文件与双份 `reminder_setting` SQL。
- **替代方案**：① 在前端直接拼接 SQLite（不可能，渲染层无 Node 权限）；② 新增独立 `ReminderRuleRepository` —— 与 `SettingRepository` 同表操作分裂、增加维护点；③ 通过 `settings:setReminderRules` 一把梭全量覆盖 —— 粒度粗、并发/误覆盖风险高，且无法表达单条启用/删除。均拒绝。
- **证据**：§1.2 #11、#12；`settings.ts`/`channels/todo.ts`/`handle.ts` 模式。
- **实现义务**：`D-DAO-01`、`D-SVC-02`、`D-IPC-01`、`D-IPC-02`、`D-UI-04`。

### D7 · 调度判定升级：星期多选 + 时间段闭区间 + 时点多选 + 节假日优先 + 按规则幂等键 + 同时点聚合单次通知

- **决策**：重构 `schedulerLogic.ts`：
  - 导出纯函数：`parseWeekdayScope(scope: string): number[]`（兼容 `MON_FRI`/`FRI`/数字 CSV，非法 token 忽略、去重升序）、`serializeWeekdays(days: number[]): string`、`parseFireTimes(raw: string): string[]`、`isTimeWithinRange(time, start, end): boolean`、`planTick(input)`。
  - `ReminderSlot` 规范化字段：`{ id, kind, fireTimes: string[], weekdays: number[], startTime, endTime, enabled }`；`SchedulerService` 从行映射（`kind='summary'` 用 `[fire_time]`）。
  - `planTick` 输入改为 `{ now, slots, isHoliday, remindersEnabled, hasFired }`（`isHoliday = holidays.isLegalHoliday(date)`）：
    - `!remindersEnabled` → 不触发任何提醒/汇总。
    - 待办提醒命中条件：`slot.enabled && kind==='reminder' && weekdays.includes(dow) && !isHoliday && fireTimes.includes(time) && isTimeWithinRange(time,start,end) && !hasFired(ruleKey) && !hasFired(legacyKey)`；其中 `ruleKey = fired:<YYYY-MM-DD>:<HH:mm>:<ruleId>`，`legacyKey = fired:<YYYY-MM-DD>:<HH:mm>`（升级当天兼容旧幂等键，避免重复提醒）。
    - 若多条规则同时命中：收集全部未消费的 `ruleKey`，`fireReminder=true`，返回 `reminderKeys`；`SchedulerService` 一次全部写入后只调用 **一次** `notify(payloads.build(date))`（提醒内容与规则无关，避免同一时点重复弹窗）。
    - 周汇总保持固定：`kind==='summary' && enabled && weekdays.includes(5) && isFriday(date) && fireTimes.includes(time) && !isHoliday && !hasFired(summaryKey)`，`summaryKey = fired:<date>:summary` 不变。
    - 错过时点不补发：仅在 `time` 恰为时点时命中，沿用既有 20s tick + `powerMonitor.resume/unlock-screen` 当前分钟判定。
  - 幂等键格式保留日期位于 `fired:` 后第 7–16 字符（`substr(key,7,10)`），使既有 `SettingRepository.deleteFiredBefore` 清理 SQL 无需变更即可兼容新旧键。
  - `HolidayService` 增加 `isLegalHoliday(date)`（`holidaySet.has(date)`）；`isNonWorkday` 保留原语义供他处使用。
- **理由**：现状 `inScope` 仅支持两种固定口径且 `isNonWorkday` 前置排除周末，无法满足自定义周末星期（证据 §1.2 #8、C-5）。按规则加幂等键满足 spec“同一规则同一日期同一提醒时点仅触发一次”；聚合通知避免重叠规则重复弹窗；保留日期段位使清理 SQL 零改动。
- **替代方案**：① 保持全局 `fired:date:time` 键 —— 两条规则同一时点会互相吞掉或重复通知，不满足“按角色/规则幂等”；② 每命中一条规则弹一次通知 —— 重复打扰；③ 把日期放到键尾并同步改清理 SQL —— 多一处迁移风险，无收益。均拒绝。
- **证据**：§1.2 #8、#9、#11；`reminder-schedule-config/spec.md` “调度触发判定 / 自定义星期与法定节假日的优先级”；补充设计约束 #5、#8。
- **实现义务**：`D-SVC-01`、`D-SCH-01`、`D-SCH-02`、`D-TEST-01`。

### D8 · 设置页提醒规则交互采用“列表 + 独立编辑器组件”，前后端共用共享校验模块

- **决策**：
  - 新增共享纯模块 `src/shared/reminderRule.ts`：常量 `WEEKDAY_LABELS`、`HHMM_PATTERN`、`DEFAULT_WEEKDAYS=[1,2,3,4,5]`、`DEFAULT_START_TIME='00:00'`、`DEFAULT_END_TIME='23:59'`、`MAX_FIRE_TIMES=24`；函数 `validateReminderRuleInput(input)` 返回 `{ok:true,value}` 或 `{ok:false,message}`；主进程服务与渲染层表单共用同一校验口径。
  - 校验规则：星期必须为非空 1–7 唯一整数集合；`startTime`/`endTime` 必须匹配 `HH:mm` 且 `endTime > startTime`；`fireTimes` 每项匹配 `HH:mm`、不得重复、最多 24 项、**允许空数组**（对应“删除规则全部时点 → 不触发提醒”场景）；`enabled` 必填布尔。
  - 设置页新增 `src/renderer/components/ReminderRulesSection.vue`（列表态：每条规则显示星期摘要、时间段、时点 chips、启用开关、编辑/删除按钮；空列表提示）与 `ReminderRuleEditor.vue`（表单态：星期多选、起止 `input[type=time]`、时点添加/删除、启用开关、保存/取消、内联校验错误）。
  - 列表放在“启动与提醒”之后的新设置分组“待办提醒规则”；删除前 `window.confirm` 二次确认；启停通过 `saveRule` 更新；保存/删除后重新 `listRules` 刷新。
  - 新增规则缺省值：星期=周一至周五、时间段 `00:00–23:59`、时点为空（提示“保存后该规则不会触发提醒，可添加提醒时点”）、启用=true。
- **理由**：规则表单为多字段动态数组交互，独立组件便于维护并与既有 SettingsPage 结构一致；共享校验避免前后端提示/接受口径漂移（`ReminderRuleService` 为权威，渲染层为即时提示）。
- **替代方案**：① 全部写在 `SettingsPage.vue` 单文件 —— 页面已 300+ 行，继续膨胀难维护；② 引入表单库（Element Plus 等） —— 违背既有“不引入 UI 组件库”选择（`weekly-todo-reminder` D10），增加包体。均拒绝。
- **证据**：§1.2 #6、#10；既有 `SettingsPage.vue` / `useSettings.ts` 结构；`reminder-schedule-config/spec.md` “配置界面与校验”。
- **实现义务**：`D-UI-01`、`D-UI-03`、`D-UI-04`、`D-TEST-01`。

### D9 · 品牌图标交付：矢量源文件 + 构建期生成脚本 + 7 尺寸 ICO，零新增运行时依赖

- **决策**：
  - 源文件：`resources/icon.svg`（512×512 主版本：白色圆角底、黑色手写体 `todo` 矢量路径、右下灰色圆点）与 `resources/icon-small.svg`（≤32px 简化版：更粗笔画、更大字幅、圆点适当缩小），均为手写路径（不依赖系统字体）。
  - 生成脚本：`scripts/build-icon.mjs` 使用既有 `electron`（devDependency，^45.6.2）离屏渲染 SVG → 16/24/32/48/64/128/256 PNG（≤32 用 `icon-small.svg`，≥48 用 `icon.svg`）→ 手工按 ICO 容器格式打包 PNG 帧写出 `resources/icon.ico`；加 `package.json` 脚本 `"build:icon": "electron scripts/build-icon.mjs"`。运行期不依赖该脚本；不新增 npm 依赖、不发起运行期网络。
  - 验证：脚本或独立检查确认 ICO 含 7 个尺寸条目；在 100%/125%/150%/200% 系统缩放下人工核验小尺寸可辨识；旧 `resources/icon.ico` 被替换。
- **理由**：满足 `app-icon-branding` 的多尺寸/清晰/本地打包要求（C-4）；用 SVG 源 + 脚本可复现、可审阅、可回归，避免二进制黑盒。复用既有 Electron 做离屏渲染不需要新依赖（仓库无 sharp/png 库，已核实 `node_modules` 无图像处理依赖），不破坏零网络约束（构建期本机运行，无网络请求）。
- **替代方案**：① 直接手工放入一个来源不明的 `.ico` —— 不可维护、无法保证 7 尺寸与一致性；② 新增 `sharp` + `png-to-ico` devDependency —— 需网络安装且增加依赖面；③ 把完整 logo 以单尺寸放大 —— 16/32 会糊，不满足小尺寸可辨识。均拒绝。
- **证据**：§1.2 #14；`electron-builder.yml` 已引用 `resources/icon.ico`；`package.json` 已有 Electron；`app-icon-branding/spec.md`；原型方向 [prototype/README.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/prototype/README.md)。
- **置信度**：中（ICO 封装与离屏渲染需 apply 时实机验证，见 R5）。
- **实现义务**：`D-RES-01`、`D-TEST-03`（人工视觉验证）、`D-DEC-01`。

### D10 · 图标同步：安装包沿用 `electron-builder.yml`，托盘复用 `icon.ico`，主窗口显式设置 `icon`

- **决策**：
  - 安装包/桌面快捷方式/开始菜单：`electron-builder.yml` 已配置 `win.icon: resources/icon.ico`、NSIS `createDesktopShortcut/createStartMenuShortcut: true`、`extraResources` 复制 `resources/icon.ico` → 保持配置不变，仅替换图标文件并通过构建验证。
  - 托盘：`createTray()` 已读取 `resourcePath('icon.ico')` 并 `nativeImage.createFromPath`，保持不变（替换 `.ico` 即生效）；增加空图标兜底日志（已有 `isEmpty()` 兜底）。
  - 主窗口：`createMainWindow()` 显式增加 `icon: nativeImage.createFromPath(resourcePath('icon.ico'))`（或路径字符串，优先 `nativeImage` 以便判空），确保开发态与安装态任务栏/Alt+Tab 图标一致。
  - `resources.ts` 可新增 `appIconImage()` 辅助函数供主窗口与托盘共用，避免两处路径拼接差异。
- **理由**：现状主窗口未设置 `icon`，开发态/部分场景会显示 Electron 默认图标；托盘与安装包已链接 `icon.ico`。统一经 `resourcePath` 读取可保证开发态（仓库 `resources/`）与打包态（`process.resourcesPath`）一致（C-4）。
- **替代方案**：① 新增独立 `tray.ico` —— 视觉需维护两份，规格要求与安装包风格一致，复用同一多尺寸 ICO 即可；② 仅在 `electron-builder.yml` 配置而不管主窗口 —— 任务栏/窗口图标在开发态与部分系统场景不一致。均拒绝。
- **证据**：§1.2 #14；[tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts)、[mainWindow.ts](file:///d:/utils/周报便签/src/main/windows/mainWindow.ts)、[resources.ts](file:///d:/utils/周报便签/src/main/utils/resources.ts)、[electron-builder.yml](file:///d:/utils/周报便签/electron-builder.yml)。
- **实现义务**：`D-RES-02`、`D-TEST-03`。

### D11 · 迁移与种子：schema v2 幂等迁移 + 保留默认规则 + 周汇总固定不开放

- **决策**：
  - `src/main/db/schema.ts` 保持 `SCHEMA_V1` 原文不变，新增 `SCHEMA_V2`（`ALTER TABLE` 三条 + `UPDATE` 两条数据回填）；`migrate.ts` 的 `MIGRATIONS` 追加 `SCHEMA_V2`，使全新库走 v1→v2、既有库仅走 v2；`schema_version` 递增至 2。
  - `seed.ts` 默认三行补全新列：`reminder_1130`（weekday_scope `1,2,3,4,5`，fire_times `["11:30"]`，00:00–23:59）、`reminder_1630`（`["16:30"]`，同星期/时段）、`summary_fri_1630`（`weekday_scope '5'`，fire_time `16:30`，fire_times `[]`，00:00–23:59）。
  - 既有数据兼容：迁移把 `MON_FRI`→`1,2,3,4,5`、`FRI`→`5`，把 `kind='reminder'` 的 `fire_times` 回填为 `["<旧 fire_time>"]`；`parseWeekdayScope` 仍兼容旧字符串以容忍异常数据；升级后默认两条提醒规则行为与升级前一致（同星期、同时间、同 `reminders_enabled` 开关）。
  - 周汇总：仍读 `kind='summary'` 行，固定周五 16:30；设置页不提供修改入口。
- **理由**：增量升级必须保证既有用户数据不丢、不重复、不漏（proposal 验收 8、C-7/C-11）。不改 `SCHEMA_V1` 保持历史迁移可追溯；数据回填在 SQL 内完成，单事务内执行。
- **替代方案**：① 直接修改 `SCHEMA_V1` 初始建表语句 —— 既有库不会重跑 v1，仍缺新列；② 在应用启动时用 JS 逐行迁移 —— 可做，但现有 `migrate.ts` 模型是 SQL 数组，SQL 足够表达且可审阅。均拒绝。
- **证据**：§1.2 #7；[migrate.ts](file:///d:/utils/周报便签/src/main/db/migrate.ts)、[schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts)、[seed.ts](file:///d:/utils/周报便签/src/main/db/seed.ts)。
- **实现义务**：`D-DB-01`、`D-DB-02`、`D-TEST-01`。

### D12 · 测试与验证：纯逻辑单测 + 窗口/快捷键单测 + 人工视觉/系统层验证，前端 E2E 仅出规范清单

- **决策**：
  - 单测（vitest，`tests/unit/`）：更新/新增 `schedulerTick.spec.ts`（新规则判定全部 Scenario 分支）、`reminderRule.spec.ts`（共享校验 + 解析 + 迁移回填）、`widgetWindow.spec.ts`（Fake `BrowserWindow` 记录 `alwaysOnTop`/`focus`/`show`/`showInactive` 调用，覆盖 D2/D3 全路径）、`widgetShortcut.spec.ts`（先注册新键失败保留旧键、恢复默认、清除、启动失败）、`petView.spec.ts`（保留拖拽/单击 + 新增宠物状态派生）。
  - 人工验证清单落 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/test-cases/weekly-report-notes/manual-validation.md`（不自动化 E2E）：覆盖系统层级置顶、不抢焦点、快捷键冲突、规则 CRUD、周末/节假日/时间段、图标多尺寸与 DPI、离线零网络、许可文件存在。
  - E2E 用例清单规范落 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/e2e/e2e-cases.md`，仅生成清单（字段：ID/用例名称/所属产品/所属模块/用例等级/用例类型/前提条件/用例步骤/预期结果/关联需求/自动化覆盖/是否 UI 用例/是否冒烟用例/创建更新时间），不自动生成/执行 E2E 脚本。
  - 测试报告落 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/reports/weekly-report-notes/unit-test-report.md`。
  - 既有仓库测试修改说明：`tests/unit/*.spec.ts` 为既有长期回归套件（`vitest.config.ts` 的 `include: ['tests/**/*.spec.ts']`），本次直接更新仓库内测试文件，不写入 `test-sources/`；人工确认点为“确认测试改动位于仓库 `tests/unit/`，属于既有回归而非一次性脚本”。

- **理由**：D1/D2 两个缺陷之所以漏测，是因为 Fake `BrowserWindow` 未记录置顶/焦点调用（诊断 §四）。补齐可断言的 Fake 与纯函数测试可在 CI/本地稳定守住回归；视觉与 Windows 窗口层级属系统行为，用人工清单验收更可靠。
- **替代方案**：① 引入 Playwright E2E —— 桌面透明置顶/全局快捷键无法可靠自动化，成本高；② 只写人工清单不写单测 —— 状态机回归靠人工易漏。均拒绝。
- **证据**：§1.2 #17；诊断 §四；`openspec/config.yaml` tasks 测试与 E2E 规则。
- **实现义务**：`D-TEST-01`、`D-TEST-02`、`D-TEST-03`、`D-E2E-01`。

---

## 4. 后端中心归属决策

**N/A（附理由）**：本变更为单机单仓库 `weekly-report-notes`（`project-profile.yaml` 仅一个 `type=fullstack` 仓库，`center_types=[BSV]` 为本地业务与数据服务，无 PSV/其他中心、无 HTTP/CSF 调用）。所有数据读写与调度均在主进程本地服务完成：待办提醒规则归属本地 `reminder_setting` 表，由 `ReminderRuleService` + `SettingRepository` 单点写入；`SchedulerService` 只读并消费；无跨中心调用路径。`project-profile.yaml` 未定义 `architecture.backend_layers`，通用后端分层模板不适用。

---

## 5. 同步/异步处理决策

- **处理模式：全同步**。所有 IPC 调用（`settings:setWidgetShortcut`、`reminder:listRules/saveRule/deleteRule`、`widget:setForm/setState`）在主进程同步读写 SQLite 并立即返回 DTO；better-sqlite3 同步驱动、WAL + `busy_timeout=3000`（`src/main/db/index.ts`）。调度 `SchedulerService.tick()` 每 20 秒同步读取规则并判定，命中后同步写幂等键、调用通知与周汇总生成。
- **判断依据**：单库本地、无跨系统/长流程/外部协议（C-14）；既有 `TodoService`、`SchedulerService` 均同步模式（§1.2 #8）。
- **用户体验影响**：规则保存/删除/启停即时返回并刷新列表；快捷键保存立即尝试注册并回显结果；调度 tick 仅遍历个位数规则行 + 一次时间比较，开销可忽略。
- **失败与补偿边界**：无异步补偿。规则保存失败返回 `ERR_VALIDATION_001`/`ERR_NOT_FOUND_001`/`ERR_DB_001` 由前端就地/Toast 提示；快捷键注册失败保留旧键并返回 `registered:false`；调度命中后先写幂等键再通知（至多一次语义，通知失败记日志不重试，不补发）；窗口持久化失败记日志不阻断交互。

---

## 6. 详细设计

### 6.1 共享契约与纯函数模块

| 文件 | 变更 | 内容 |
|---|---|---|
| `src/shared/types.ts` | 修改 | 新增 `ReminderRuleDTO`、`ReminderRuleInput`（`{ id?: string; weekdays: number[]; startTime: string; endTime: string; fireTimes: string[]; enabled: boolean }`）；`SettingsDTO` 增加 `widgetShortcutRegistered: boolean`；`IpcContract` 增加 `reminder:listRules` / `reminder:saveRule` / `reminder:deleteRule`；`IPC_CHANNELS` 同步追加三通道；`APP_EVENTS` 不变（仍 `todo:changed`/`summary:changed`/`widget:form-changed`） |
| `src/shared/reminderRule.ts` | 新增 | 共享常量、类型与纯函数：`validateReminderRuleInput`、`serializeWeekdays`、`parseWeekdayScope`、`parseFireTimes`、`isTimeWithinRange`、`WEEKDAY_LABELS`、`DEFAULT_WEEKDAYS`、`DEFAULT_TIME_RANGE`、`MAX_FIRE_TIMES` |
| `src/shared/shortcut.ts` | 新增 | `DEFAULT_WIDGET_SHORTCUT = 'CommandOrControl+Alt+W'`、`isAcceleratorLike(value)`（可选辅助，非空串须含至少一个修饰键片段与一个非修饰键片段） |
| `src/shared/petView.ts` | 修改 | 保留 `createPetPointerTracker`、`hasOpenTodos`；新增 `resolvePetVisual(hasOpen: boolean): { variant: 'active' \| 'idle'; statusText: string; badge: string }` 供 `PetMascot.vue` 与单测使用 |
| `src/main/ipc/error.ts` / `errors.ts` | 复用 | 复用既有错误码：`ERR_VALIDATION_001`、`ERR_NOT_FOUND_001`、`ERR_DB_001`；不新增错误码 |

**`ReminderRuleDTO` 字段定义**

| 字段 | 类型 | 可空 | 说明 |
|---|---|---|---|
| `id` | `string` | 否 | 规则 ID（默认规则沿用 `reminder_1130`/`reminder_1630`；新建为 UUID） |
| `weekdays` | `number[]` | 否 | 适用星期，元素 1–7（1=周一…7=周日），非空、唯一、升序 |
| `startTime` | `string` | 否 | 生效时间段开始 `HH:mm` |
| `endTime` | `string` | 否 | 生效时间段结束 `HH:mm`，严格大于 `startTime` |
| `fireTimes` | `string[]` | 否 | 提醒时点 `HH:mm` 数组，唯一、升序、允许为空（空=不触发） |
| `enabled` | `boolean` | 否 | 是否启用 |

### 6.2 主进程：快捷键管理与窗口控制

#### 6.2.1 `WidgetShortcutManager`（`src/main/system/widgetShortcut.ts`，新增）

```ts
export interface WidgetShortcutResult { accelerator: string; registered: boolean }
export interface WidgetShortcutDeps {
  settings: Pick<SettingRepository, 'get' | 'set'>
  register: (accelerator: string, callback: () => void) => boolean
  unregister: (accelerator: string) => void
  onTrigger: () => void
  log?: { warn: (msg: string, meta?: unknown) => void }
}
export class WidgetShortcutManager {
  constructor(deps: WidgetShortcutDeps)
  init(): WidgetShortcutResult                    // 启动注册
  apply(accelerator: string): WidgetShortcutResult // 修改/清除/恢复默认共用
  getConfigured(): string                         // 存储值；缺省返回 DEFAULT_WIDGET_SHORTCUT
  isRegistered(): boolean                         // 已配置且活动键==配置键；配置为空视为 true
  getActive(): string | null
}
```

行为与步骤：

1. `getConfigured()`：`settings.get('widget_shortcut') ?? DEFAULT_WIDGET_SHORTCUT`（`''` 合法，表示用户已清除，不再回退默认）。
2. `init()`：`configured = getConfigured()`；`configured===''` → `active=null`，返回 `{accelerator:'', registered:true}`；非空 → 尝试 `register(configured, onTrigger)`（捕获异常视为 false）；成功 → `active=configured`，返回 `{accelerator:configured, registered:true}`；失败 → `active=null`，`log.warn('register widget shortcut failed', { accelerator: configured })`，返回 `{accelerator:configured, registered:false}`（不改写已存配置）。
3. `apply(requested)`：
   - ① `requested===''`：若 `active` 非空 `unregister(active)`；`settings.set('widget_shortcut','')`；`active=null`；返回 `{accelerator:'', registered:true}`。
   - ② `requested===active`：返回 `{accelerator:requested, registered:true}`。
   - ③ `register(requested, onTrigger)`（try/catch）：失败 → 不注销旧键、不写存储，返回 `{accelerator: active ?? '', registered:false}`；成功 → 若 `active` 非空且 `!== requested` 则 `unregister(active)`；`settings.set('widget_shortcut', requested)`；`active=requested`；返回 `{accelerator:requested, registered:true}`。
4. `isRegistered()`：`configured==='' ? true : active===configured`。
5. 调用方与 `globalShortcut` 绑定：`register = (acc, cb) => { try { return globalShortcut.register(acc, cb) } catch { return false } }`，`unregister = (acc) => { try { globalShortcut.unregister(acc) } catch { /* ignore */ } }`，`onTrigger = () => widgetWindow.toggleForm()`。

> 对应 `widget-shortcut/spec.md`：展示/录制/重启保持/ESC 取消（由 UI D-UI-02 承接）、注册失败保留原键、恢复默认、清除均在本类闭环。

#### 6.2.2 `WidgetWindowController` 改造（`src/main/windows/widgetWindow.ts`，修改）

新增/调整字段与方法：

| 成员 | 设计 |
|---|---|
| `private summonedTop = false` | 卡片“快捷键唤出置顶”内存标志，不持久化 |
| `private static readonly TOP_LEVEL = 'screen-saver'`（或模块常量） | 置顶级别统一 |
| `browserWindow()` | `alwaysOnTop: this.state.form === 'pet' \|\| this.state.pinned`；创建后若 `form==='pet' \|\| state.pinned` 调用 `win.setAlwaysOnTop(true, 'screen-saver')`；删除“浮标态恒非置顶”旧注释 |
| `applyFormGeometry(win)` | pet 分支：`win.setAlwaysOnTop(true, 'screen-saver')`（替换原 `false`）；card 分支：`win.setAlwaysOnTop(this.state.pinned \|\| this.summonedTop, ..., level)`（true→`screen-saver`，false→`normal`） |
| `setForm(form, opts?)` | 新增 `opts: { forceTop?: boolean; focus?: boolean } = {}`；pet 分支：清 `summonedTop=false`、`setAlwaysOnTop(true,'screen-saver')`、bounds 浮标；card 分支：`setAlwaysOnTop(opts.forceTop \|\| state.pinned \|\| summonedTop, 对应级别)`、bounds 卡片；`state.form=form`；收尾：`opts.focus ? (win.show(); win.focus()) : win.showInactive()`；若 `opts.forceTop` 置 `summonedTop=true`；`persist()`；广播 `widget:form-changed`；失败保持原形态且不广播（沿用现状） |
| `activateCard()`（私有，供 `toggleForm`） | 令目标 `card`：若当前已可见且 `form==='card'` 不会走此分支；否则调用 `setForm('card', { forceTop: true, focus: true })`；若窗口隐藏且 `form==='card'`，先确保 bounds/置顶再 `show()+focus()`、`state.visible=true`、`persist()`、`notifyVisibility(true)`、广播 `widget:form-changed`（仅 `form` 未变时仍广播以让渲染根同步；注：已有 form 已为 card 时渲染层无需切换） |
| `toggleForm()` | `const win = this.browserWindow()`；若 `!win.isVisible()` → `activateCard()`；否则若 `state.form==='pet'` → `setForm('card', { forceTop: true, focus: true })`；否则（card）→ `setForm('pet')` |
| `applyState(patch)` | `pinned` 补丁仅在 `!isPet` 生效：更新 `state.pinned`，`this.summonedTop=false`，按 `state.pinned` 设置 `setAlwaysOnTop(state.pinned, state.pinned ? 'screen-saver' : 'normal')`；`visible=true` 分支：`isPet` 时 `win.showInactive()`，否则 `win.show(); win.focus()`；`visible=false` 时 `win.hide()` 并 `this.summonedTop=false` |
| `show(focus)` | 若当前 `form==='pet'`，忽略 `focus` 强制走 `showInactive()` 路径（不抢焦点）；卡片行为不变（`focus=true` 时 `show()+focus()`） |
| `hide()` | 保持既有逻辑，追加 `this.summonedTop=false` |
| `restoreOnStartup()` | 恒 `form='pet'`，`show(false)` → 由 `applyFormGeometry` 设 `screen-saver` 置顶 + `showInactive()` |
| `persist()` | 不写 `summonedTop`；`form` 仍不持久化（沿用 D2 既有决策） |

**行为矩阵（快捷键 vs 渲染层）**

| 入口 | 当前状态 | 结果 | 置顶级别 | 焦点 |
|---|---|---|---|---|
| 快捷键 `toggleForm()` | 隐藏（任意内存 form） | 设为 card 并显示 | card：`screen-saver`（`summonedTop`） | `show()+focus()` 抢焦点 |
| 快捷键 `toggleForm()` | 可见 pet | 切 card | `screen-saver` | `show()+focus()` |
| 快捷键 `toggleForm()` | 可见 card | 切 pet | `screen-saver`（宠物恒置顶） | `showInactive()` 不抢焦点 |
| 单击宠物 `widget:setForm {card}` | 可见 pet | 切 card | card：`state.pinned ? screen-saver : normal` | `showInactive()` |
| 卡片“收起” `widget:setForm {pet}` | 可见 card | 切 pet | `screen-saver` | `showInactive()` |
| 托盘显示 `show(true)` | 隐藏 pet | 显示 pet | `screen-saver` | 强制 `showInactive()` |
| 托盘显示 `show(true)` | 隐藏 card | 显示 card | card：`state.pinned ? screen-saver : normal`（`summonedTop` 已随 hid 重置） | `show()+focus()`（沿用现状） |
| 启动恢复 `restoreOnStartup()` | — | pet 显示 | `screen-saver` | `showInactive()` |

#### 6.2.3 启动装配与设置通道（`index.ts` / `settings.ts`，修改）

- `index.ts`：移除内联 `currentWidgetShortcut`/`applyWidgetShortcut`/`storedWidgetShortcut`；在 `widgetWindow` 创建后构造 `WidgetShortcutManager`（依赖见 §6.2.1），调用 `shortcutManager.init()`；`registerIpc` 的 `getSettings` 返回 `widgetShortcut: shortcutManager.getConfigured()`、`widgetShortcutRegistered: shortcutManager.isRegistered()`；`setWidgetShortcut: (accelerator) => shortcutManager.apply(accelerator)`。
- `channels/settings.ts`：依赖类型 `setWidgetShortcut` 返回类型不变（`{ accelerator: string; registered: boolean }`）；`getSettings` 的 `SettingsDTO` 新字段由 index 填充。
- `validate.ts`：`validateWidgetShortcut` 继续校验字符串 ≤64 并 trim；不阻断空串（清除语义）。

### 6.3 主进程：提醒规则数据层、服务层与调度

#### 6.3.1 数据模型与迁移（`schema.ts` / `migrate.ts` / `seed.ts`，修改）

见 §6.11 DDL 草案与迁移 SQL。要点：

- `SCHEMA_V1` 保持不变；新增 `SCHEMA_V2` 追加至 `MIGRATIONS`。
- `SettingRepository.ReminderSettingRow` 类型扩展四字段：`fire_times: string`、`start_time: string`、`end_time: string`（连同既有 `id/kind/fire_time/weekday_scope/enabled`）。
- `seed.ts` 的 `DEFAULT_REMINDERS` 补全 `fireTimes`、`startTime`、`endTime` 并更新 INSERT 语句列清单；`INSERT OR IGNORE` 幂等语义保持。

#### 6.3.2 `SettingRepository` 扩展（`src/main/repositories/settingRepository.ts`，修改）

| 方法签名 | 行为 |
|---|---|
| `listReminderSettings(): ReminderSettingRow[]` | 既有查询保留（列已含新列），供调度读取全部行；`ORDER BY fire_time ASC, id ASC` |
| `listReminderRuleRows(): ReminderSettingRow[]` | `WHERE kind = 'reminder' ORDER BY fire_time ASC, id ASC` |
| `getReminderSetting(id: string): ReminderSettingRow \| null` | 按 `id` 查询单行（含 summary 行，服务层判定 `kind`） |
| `insertReminderRule(row: { id; fire_time; weekday_scope; fire_times; start_time; end_time; enabled: number }): void` | `INSERT INTO reminder_setting(id, kind, fire_time, weekday_scope, enabled, fire_times, start_time, end_time) VALUES(?, 'reminder', ?, ?, ?, ?, ?, ?)` |
| `updateReminderRule(row: { id; fire_time; weekday_scope; fire_times; start_time; end_time; enabled: number }): number` | `UPDATE reminder_setting SET fire_time=?, weekday_scope=?, fire_times=?, start_time=?, end_time=?, enabled=? WHERE id=? AND kind='reminder'`，返回 changes |
| `deleteReminderRule(id: string): number` | `DELETE FROM reminder_setting WHERE id=? AND kind='reminder'`，返回 changes |

> 单语句原子；不引入事务包装（无多表写入）。

#### 6.3.3 `ReminderRuleService` 与 IPC（新增）

`src/main/services/reminderRuleService.ts`：

```ts
export class ReminderRuleService {
  constructor(private readonly settings: SettingRepository)
  list(): ReminderRuleDTO[]
  save(input: ReminderRuleInput): ReminderRuleDTO
  delete(input: { id: string }): { id: string; deleted: true }
}
```

- `toDto(row)`：`weekdays = parseWeekdayScope(row.weekday_scope)`、`fireTimes = parseFireTimes(row.fire_times)`、`startTime/endTime` 取列值、`enabled = row.enabled === 1`。
- `list()`：`listReminderRuleRows().map(toDto)`。
- `save(input)`：调用 `validateReminderRuleInput(input)`；`!ok` → 抛 `new AppError(ERROR_CODES.VALIDATION_001, message)`；规范化 `weekdays` 升序、`fireTimes` 升序；`id` 存在 → `getReminderSetting(id)` 检查存在且 `kind==='reminder'`，不存在抛 `new AppError(ERROR_CODES.NOT_FOUND_001, '提醒规则不存在')`，`updateReminderRule`；`id` 缺省 → `randomUUID()`，`insertReminderRule`；写旧列镜像 `fire_time = fireTimes[0] ?? ''`、`weekday_scope = serializeWeekdays(weekdays)`、`fire_times = JSON.stringify(fireTimes)`、`enabled = input.enabled ? 1 : 0`；返回 `toDto` 读数结果。
- `delete({ id })`：`deleteReminderRule(id)` 返回 0 → 抛 `ERR_NOT_FOUND_001`（“提醒规则不存在”）；返回 `{ id, deleted: true }`。
- `channels/reminder.ts` 扩展依赖：`rules: ReminderRuleService`；注册 `reminder:listRules`（`validateNoInput`）、`reminder:saveRule`（`validateSaveReminderRule`）、`reminder:deleteRule`（`validateDeleteReminderRule`）。
- `validate.ts` 新增：
  - `validateSaveReminderRule(payload)`：对象校验；`id` 可选字符串 ≤100；`weekdays` 必须为数字数组；`startTime`/`endTime` 必须为字符串（长度 ≤5 或后续共享校验报错）；`fireTimes` 必须为字符串数组；`enabled` 必须布尔；类型不符抛 `ERR_VALIDATION_001`。
  - `validateDeleteReminderRule(payload)`：`id` 必填字符串 ≤100。
- `register.ts`：`IpcDependencies` 增加 `reminderRules: ReminderRuleService`，`registerReminderChannels` 注入 `rules`。

#### 6.3.4 调度判定 `schedulerLogic.ts`（修改）

```ts
export interface ReminderSlot {
  id: string
  kind: 'reminder' | 'summary'
  fireTimes: string[]
  weekdays: number[]       // 1..7
  startTime: string        // HH:mm
  endTime: string          // HH:mm
  enabled: boolean
}
export interface TickPlan {
  date: string
  time: string
  fireReminder: boolean
  reminderKeys: string[]   // 本次要写入的幂等键
  reminderRuleIds: string[]
  fireSummary: boolean
  summaryKey: string
}
export function planTick(input: {
  now: Date
  slots: ReminderSlot[]
  isHoliday: boolean
  remindersEnabled: boolean
  hasFired: (key: string) => boolean
}): TickPlan
```

判定步骤：

1. `date = formatLocalDate(now)`、`time = hhmm(now)`、`summaryKey = fired:${date}:summary`。
2. `!remindersEnabled` → 返回默认 plan（不触发）。
3. `dow = dayOfWeek(date)`。
4. 待办提醒候选：遍历 `slots` 中 `enabled && kind==='reminder' && weekdays.includes(dow) && !isHoliday && fireTimes.includes(time) && isTimeWithinRange(time, slot.startTime, slot.endTime)`；对每条计算 `ruleKey = fired:${date}:${time}:${slot.id}`、`legacyKey = fired:${date}:${time}`；若 `!hasFired(ruleKey) && !hasFired(legacyKey)` 则加入 `matched`。
5. `matched.length > 0` → `fireReminder=true`、`reminderKeys = matched.map(m => fired:${date}:${time}:${m.id})`、`reminderRuleIds = matched.map(m => m.id)`。
6. 周汇总候选：找 `enabled && kind==='summary' && weekdays.includes(5) && isFriday(date) && fireTimes.includes(time) && !isHoliday && !hasFired(summaryKey)`；命中则 `fireSummary=true`。
7. 返回 plan。

> 优先级：法定节假日（`isHoliday`）对提醒与汇总都一票否决；非节假日时用户勾选的星期（含周六/周日）正常生效（C-5）。时间段为闭区间：`time >= startTime && time <= endTime` 且 `startTime < endTime` 由保存校验保证。

#### 6.3.5 `SchedulerService.tick`（修改）

1. `rows = settings.listReminderSettings()` → 映射 `slots`：
   - `fireTimes = row.kind === 'summary' ? [row.fire_time] : parseFireTimes(row.fire_times)`
   - `weekdays = parseWeekdayScope(row.weekday_scope)`
   - `startTime = row.start_time`、`endTime = row.end_time`
   - `enabled = row.enabled === 1`
2. `isHoliday = holidays.isLegalHoliday(formatLocalDate(now))`（`HolidayService` 新增 `isLegalHoliday(date) = holidaySet.has(date)`）。
3. `plan = planTick({ now, slots, isHoliday, remindersEnabled, hasFired: (key) => settings.get(key) !== null })`。
4. 若 `plan.fireReminder`：先逐条 `settings.set(key, '1')` 写入 `plan.reminderKeys`；再 `try { notify(payloads.build(plan.date)) } catch { onError(error, 'scheduler.notify') }`（只通知一次）。
5. 若 `plan.fireSummary`：`settings.set(plan.summaryKey, '1')`；`try { summaries.generate(weekStartOf(plan.date), 'auto') } catch { onError(error, 'scheduler.summary') }`。
6. 清理逻辑不变：`settings.deleteFiredBefore(addDays(todayLocal(), -60))`；新旧幂等键均以 `fired:` + `YYYY-MM-DD` 开头，`substr(key,7,10)` 仍取到日期。

### 6.4 渲染层设计

技术栈锁定（C-12）：Vue `^3.5.47`、vue-router `^4.6.5`（hash）、TypeScript `^5.9.3`、Vite `^7.0.0`、electron-vite `^6.0.0`；不引入 UI 组件库。

#### 6.4.1 设置页快捷键区（`SettingsPage.vue`，修改）

- “唤出快捷键”行：展示 `shortcutLabel`（来自 `settings.widgetShortcut`，空串显示“未设置”）；当 `settings.widgetShortcut` 非空且 `!settings.widgetShortcutRegistered` 时显示内联错误“快捷键注册失败（可能被其他程序占用），请重新录制或恢复默认”。
- 操作按钮：`修改`（录制中显示“按下组合键…”）；`清除`（当 `widgetShortcut` 非空）；`恢复默认`（当 `widgetShortcut !== DEFAULT_WIDGET_SHORTCUT` 或未注册时显示）。点击恢复默认调用 `store.setWidgetShortcut(DEFAULT_WIDGET_SHORTCUT)`。
- 录制引导：点击修改后显示“请按下包含 Ctrl / Alt / Shift / Win 中至少一个修饰键的组合键，按 Esc 取消”。按下无效组合（仅修饰键或无修饰键）时显示内联提示“快捷键必须包含至少一个修饰键（Ctrl / Alt / Shift / Win）”，保持录制态并保持当前生效快捷键不变。
- 保存结果处理：`registered=true` → toast 成功并更新 `settings.widgetShortcut/widgetShortcutRegistered`；`registered=false` → 内联错误提示 + toast “快捷键注册失败，可能已被其他程序占用，原快捷键保持不变”，并将展示值回写为返回的 `accelerator`（旧生效键或空）。
- 清除成功：toast “已清除唤出快捷键”，展示“未设置”，恢复默认按钮出现；下方说明“仍可单击宠物或托盘显示组件”。
- 文案更新：快捷键副标题改为“组件隐藏或处于宠物态时按下即展开为卡片并置顶聚焦；卡片态再按收起回宠物”。

#### 6.4.2 设置页提醒规则区（新增 `ReminderRulesSection.vue` / `ReminderRuleEditor.vue`，`useSettings.ts` / `desktop.ts` 修改）

- `src/renderer/api/desktop.ts`：新增
  - `listReminderRules: () => invoke('reminder:listRules', undefined)`
  - `saveReminderRule: (input: ReminderRuleInput) => invoke('reminder:saveRule', input)`
  - `deleteReminderRule: (id: string) => invoke('reminder:deleteRule', { id })`
- `src/renderer/stores/useSettings.ts`：
  - state 增加 `reminderRules: ReminderRuleDTO[]`、`savingRule: boolean`、`ruleError: string | null`。
  - `load()` 并行加载 `getSettings` 与 `listReminderRules`（失败时沿用 `reportError`，规则区显示错误态/重试）。
  - `loadReminderRules()`、`saveReminderRule(input): Promise<{ ok: boolean; message?: string }>`、`deleteReminderRule(id): Promise<boolean>`；`saveReminderRule` 捕获 `AppError` 返回 `message` 供表单内联展示，成功后重新 `loadReminderRules()`；`deleteReminderRule` 成功 toast 并重新加载。
- `ReminderRulesSection.vue`（挂在 `SettingsPage.vue` 的“启动与提醒”分组之后的新分组“待办提醒规则”）：
  - 头部：标题“待办提醒规则”、副标题“按星期、生效时间段与提醒时点自由配置；周汇总仍固定每周五 16:30”、按钮“新增规则”。
  - 列表：每条规则显示“适用星期（周一至周五 等）· 时间段（`00:00–23:59` 显示为全天）· 时点 chips · 启用开关 · 编辑 · 删除”；空列表显示“暂无待办提醒规则”+ 新增按钮。
  - 启用开关：调用 `saveReminderRule({ ...rule, enabled: next })`；保存中禁用。
  - 删除：`window.confirm('确定删除该待办提醒规则？')` 后调用 `deleteReminderRule(id)`。
  - 编辑/新增：切换到 `ReminderRuleEditor.vue` 表单（内联展开或弹层，默认内联卡片）。
- `ReminderRuleEditor.vue`：
  - props：`initial?: ReminderRuleDTO`；emits：`save(input: ReminderRuleInput)`、`cancel()`。
  - 状态：`weekdays: number[]`（默认 `[1,2,3,4,5]`）、`startTime='00:00'`、`endTime='23:59'`、`fireTimes: string[]`（默认 `[]`）、`enabled=true`、`fireInput=''`、`errorMessage=''`。
  - 星期：7 个可切换按钮（一/二/三/四/五/六/日），aria-pressed。
  - 时间段：两个 `<input type="time">`；时点：`<input type="time">` + “添加”按钮，时点 chips 带删除按钮；去重由校验提示。
  - 保存：调用共享 `validateReminderRuleInput`；不通过显示 `message` 并阻止提交；通过 emit `save`（父组件调 store）。
  - 取消：重置并返回列表态。
- 设置页顶部文案与“提醒时间”静态行移除/替换：原“提醒时间”行改为在规则区展示；intro 文案“提醒时点与周五汇总口径保持固定”改为“待办提醒规则可按需配置；周五汇总口径固定”。保留全局“待办提醒”总开关及其说明。

#### 6.4.3 桌面宠物视图与吉祥物（`PetView.vue` 修改 + `PetMascot.vue` 新增）

- `PetView.vue`：
  - 数据：`openCount = ref(0)`（`api.listTodos({ filter: 'open' })` 的 `length`）；`hasOpen = computed(() => openCount.value > 0)`；订阅 `todo:changed` 重算（保留既有订阅与清理）。
  - 交互：保留 `createPetPointerTracker`（阈值 4px、拖拽节流写入 `api.setWidgetState({x,y})`、`pointerup` 补最终位置、未拖动视为单击调用 `api.setForm('card')`）；保留键盘 Enter/Space 展开；增加 `hovered` 状态（`@pointerenter/@pointerleave`）用于反馈。
  - 模板：根容器 `role="button"`、`aria-label="待办桌面宠物，单击展开，拖动可移动"`；内嵌 `<PetMascot :has-open="hasOpen" :hovered="hovered" :pressed="pressing" />`；`pointerdown` 时 `pressing=true`，`pointerup/pointercancel` 复位。
- `PetMascot.vue`：
  - 纯展示组件，props `{ hasOpen: boolean; hovered: boolean; pressed: boolean }`；使用 `resolvePetVisual(hasOpen)` 取 `variant/statusText/badge`。
  - 内联 SVG（约 56×56 viewBox 0 0 56 56）：白色便签身体（圆角+折角）、黑色手写风眼睛/嘴、胸前 `todo` 小字、小手臂、右下状态点；`hasOpen` 时眼睛睁开+状态点高亮+角标显示未完成数（`badge`）；无未完成时眼睛放松+状态点灰色；不使用任何外部图片/字体，`<title>` 提供状态文案。
  - CSS：`.pet-mascot:hover` 或 `:class="{ 'is-hovered': hovered }"` 上浮/手部摆动动画；`.is-pressed` 轻微压缩；`@media (prefers-reduced-motion: reduce)` 关闭动画；全部样式 scoped 在组件内；不改变 `PET_FORM_SIZE`。
  - 文件头注释声明“自绘原创、无第三方素材”；许可/来源说明同步落 `resources/ASSETS-LICENSE.md`。
- `src/shared/petView.ts`：新增 `resolvePetVisual(hasOpen)`：
  - `hasOpen=true` → `{ variant: 'active', statusText: '有未完成待办', badge: '待办' }`（或角标用数量，由 PetView 传 openCount 作为可选 prop；设计定：`PetMascot` 可选 `count?: number`，角标显示数量，`resolvePetVisual` 提供 `badgeLabel` 默认“待办”）。
  - `hasOpen=false` → `{ variant: 'idle', statusText: '没有未完成待办', badge: '' }`。

#### 6.4.4 主窗口与托盘图标（`resources.ts` / `mainWindow.ts` / `tray.ts`，修改）

- `resources.ts` 新增：
  ```ts
  import { nativeImage } from 'electron'
  export function appIconImage(): Electron.NativeImage {
    return nativeImage.createFromPath(resourcePath('icon.ico'))
  }
  ```
- `mainWindow.ts`：`new BrowserWindow({ ..., icon: appIconImage() })`（若 `isEmpty()` 则仍传路径或省略由 Electron 默认，记录 warn 可选；简单起见直接传 `appIconImage()`，空图时 Electron 回退默认）。
- `tray.ts`：改用 `const icon = appIconImage()`，保留 `icon.isEmpty() ? nativeImage.createEmpty() : icon` 兜底。
- `electron-builder.yml`：核对 `win.icon: resources/icon.ico`、`extraResources: resources/icon.ico -> icon.ico`、`files: resources/**` 不变；如需在构建后清理旧图标缓存由人工验收。

#### 6.4.5 敏感信息处理

- 本变更不涉及账号、手机号、证件号等敏感信息；设置页/宠物/规则配置均本地数据，日志不记录待办正文（既有 `logger.ts` 约束）；规则错误提示只含字段级业务文案。

### 6.5 资源交付与构建

- 新增 `resources/icon.svg`、`resources/icon-small.svg`、`scripts/build-icon.mjs`；`package.json` scripts 增加 `"build:icon": "electron scripts/build-icon.mjs"`。
- `scripts/build-icon.mjs` 步骤：
  1. `app.whenReady()` 后对每个目标尺寸 `[16,24,32,48,64,128,256]`：选源 SVG（≤32 用 `icon-small.svg`，其余 `icon.svg`）；创建隐藏 `BrowserWindow({ width:size, height:size, show:false, frame:false, transparent:true, webPreferences:{ offscreen:true } })`；`loadFile` 一个临时 HTML 或 `loadURL('data:text/html,...')` 内联 SVG（背景透明/白底，按设计）；`await win.webContents.loadURL(...)` 后 `capturePage({ x:0,y:0,width:size,height:size })` 取 `NativeImage.toPNG()`；销毁窗口。
  2. 组装 ICO：`ICONDIR`（`reserved=0, type=1, count=7`）+ 每条 `ICONDIRENTRY`（width/height，256 记 0；colorCount=0；reserved=0；planes=1；bitCount=32；bytesInRes；imageOffset）+ 各 PNG 字节；写入 `resources/icon.ico`。
  3. 输出校验摘要（各尺寸字节数）；脚本不访问网络。
  - 如离屏渲染在目标 Electron/Windows 组合下不可用，回退方案：在同脚本改用 `win.show=false` 普通窗口 `capturePage`（需桌面会话）或允许人工用等价工具产出同规格 ICO 并在任务备注记录；不得改变“多尺寸 + 源码 SVG + 许可说明”交付约束。
- `resources/ASSETS-LICENSE.md`：记录 `icon.svg`/`icon-small.svg`/`icon.ico` 与 `PetMascot.vue` 内联 SVG 的来源（自绘原创）、许可（随项目 `UNLICENSED` 自有资产，可随应用分发）、日期；声明不使用奶龙/DeepSeek 二创等第三方角色。
- 零网络核验：运行期无新增 `fetch`/远程 URL；CSP 未放宽；图标生成脚本仅本地 Electron 渲染。

### 6.6 前后端接口契约（概要，完整字段见 contracts.md）

| 调用方 | 接口/通道 | 入参 | 出参 | 异常表现 |
|---|---|---|---|---|
| 设置页 | `settings:get`（改出参） | 无 | `SettingsDTO`（新增 `widgetShortcutRegistered: boolean`；`widgetShortcut` 为配置值，`''`=已清除） | 统一信封错误 |
| 设置页 | `settings:setWidgetShortcut`（改语义） | `{accelerator: string}` | `{accelerator: string; registered: boolean}`；失败时 `accelerator` 为原生效键（或 `''`） | `ERR_VALIDATION_001`；注册失败不抛错、`registered:false` |
| 设置页 | `reminder:listRules`（新增） | 无 | `ReminderRuleDTO[]` | `ERR_DB_001` |
| 设置页 | `reminder:saveRule`（新增） | `ReminderRuleInput` | `ReminderRuleDTO` | `ERR_VALIDATION_001`（消息为具体校验文案）、`ERR_NOT_FOUND_001`（更新不存在） |
| 设置页 | `reminder:deleteRule`（新增） | `{id: string}` | `{id: string; deleted: true}` | `ERR_VALIDATION_001`、`ERR_NOT_FOUND_001` |
| 组件渲染层 | `widget:setForm`（沿用） | `{form: 'pet'\|'card'}` | `WidgetStateDTO` | `ERR_VALIDATION_001` |
| 主进程内部 | `WidgetWindowController.toggleForm()`（快捷键） | 无 | `WidgetStateDTO` | 失败保持原形态并记日志 |
| 主进程内部 | `WidgetShortcutManager.apply/init`（快捷键配置） | accelerator | `{accelerator, registered}` | 注册失败保留旧键 |

### 6.7 OUTBOUND / INBOUND 外部协议字段映射

**N/A（附理由）**：本变更无任何外部系统/HTTP/PIP/SDK/MQ/ESB 协议调用；所有数据交互为本机 Electron IPC（`ipcMain.handle` / `webContents.send`）与本地 SQLite 文件，不涉及外部协议字段大小写映射或“由内层 X 补齐”责任划分。

### 6.8 API 网关路由

**N/A（附理由）**：单机应用无 BFF/PSV/页面网关与 HTTP 路由；本机 IPC 通道清单见 §6.6 与 contracts.md §2。

### 6.9 数据流图

#### 6.9.1 快捷键唤出置顶与收起

```mermaid
sequenceDiagram
    participant U as 用户
    participant OS as Windows 全局热键
    participant M as WidgetShortcutManager
    participant W as WidgetWindowController
    participant R as WidgetRoot/PetView/WidgetApp

    U->>OS: 按下唤出快捷键
    OS->>M: onTrigger()
    M->>W: toggleForm()
    alt 窗口隐藏
        W->>W: activateCard(): 设置 card 几何 + setAlwaysOnTop(true,'screen-saver')
        W->>W: show() + focus()、visible=true、persist()
        W-->>R: 广播 widget:form-changed {form:'card'}
    else 可见且 form=pet
        W->>W: setForm('card',{forceTop:true,focus:true})
        W->>W: setAlwaysOnTop(true,'screen-saver') + show()+focus()
        W-->>R: 广播 widget:form-changed {form:'card'}
    else 可见且 form=card
        W->>W: setForm('pet')：恒置顶 screen-saver + showInactive()
        W-->>R: 广播 widget:form-changed {form:'pet'}
    end
```

对应文字条目：`toggleForm` 三态与 `activateCard` 见 §6.2.2；`WidgetShortcutManager.onTrigger` 绑定见 §6.2.1；`widget:form-changed` 消费见 `WidgetRoot.vue`（现状）与契约 §2。

#### 6.9.2 提醒规则保存与调度触发

```mermaid
sequenceDiagram
    participant U as 用户
    participant S as SettingsPage/ReminderRuleEditor
    participant I as IPC reminder:saveRule
    participant SVC as ReminderRuleService
    participant REPO as SettingRepository
    participant DB as SQLite reminder_setting
    participant SCH as SchedulerService
    participant H as HolidayService
    participant N as Notifier/ReminderWindow

    U->>S: 编辑规则并保存
    S->>S: validateReminderRuleInput(共享校验)
    S->>I: invoke('reminder:saveRule', input)
    I->>SVC: save(input)
    SVC->>SVC: validateReminderRuleInput + 规范化
    SVC->>REPO: insertReminderRule/updateReminderRule
    REPO->>DB: INSERT/UPDATE reminder_setting
    SVC-->>I: ReminderRuleDTO
    I-->>S: 查询结果（刷新列表）

    loop 每 20 秒 tick
        SCH->>REPO: listReminderSettings()
        REPO->>DB: SELECT *
        SCH->>H: isLegalHoliday(date)
        SCH->>SCH: planTick(slots, isHoliday, hasFired)
        alt 命中待办提醒规则
            SCH->>DB: app_setting 写入 reminderKeys（fired:date:time:ruleId）
            SCH->>N: notify(payloads.build(date)) 一次
        end
        alt 周五16:30汇总命中
            SCH->>DB: app_setting 写入 summaryKey
            SCH->>SCH: summaries.generate(weekStart,'auto')
        end
    end
```

对应文字条目：共享校验 §6.1/D8；服务与仓储 §6.3.2/§6.3.3；调度映射与判定 §6.3.4/§6.3.5；通知/周汇总既有行为 §1.2 #8。

#### 6.9.3 桌面宠物互动与单击展开

```mermaid
sequenceDiagram
    participant U as 用户
    participant V as PetView/PetMascot
    participant ICPC as IPC widget:setForm/widget:setState
    participant W as WidgetWindowController
    participant T as TodoService/todo:changed

    T-->>V: todo:changed（或 onMounted 拉取 todo:list{filter:'open'})
    V->>V: openCount/hasOpen 更新 → resolvePetVisual → PetMascot 状态
    U->>V: 悬停（pointerenter）
    V->>V: hovered=true → CSS 轻量动画反馈（不改数据）
    U->>V: pointerdown/pointermove/pointerup
    alt 位移超过 4px
        V->>ICPC: widget:setState {x,y}（节流）
        W->>W: 更新 petPosition 并持久化 widget_pet_state
    else 单击
        V->>ICPC: widget:setForm {form:'card'}
        W->>W: 切 card（按 state.pinned 置顶）+ showInactive()
        W-->>V: 广播 widget:form-changed
    end
```

对应文字条目：`PetView` 拖拽/单击状态机与 `PetMascot` 状态见 §6.4.3；窗口切换 §6.2.2；数据订阅现状 §1.2 #13。

### 6.10 异常处理与兜底策略

| 场景 | 后端/主进程处理 | 前端表现 | 兜底 |
|---|---|---|---|
| 快捷键注册失败/被占用（保存时） | manager 不注销旧键、不写配置，返回 `registered:false` + 旧 `accelerator` | 内联错误 + Toast“原快捷键保持不变”，展示回旧键 | 旧键继续有效；可重录或恢复默认 |
| 启动时已存快捷键注册失败 | `init()` 记 `logger.warn`，`active=null`，配置不改写 | 设置页显示配置值 + 未生效提示 + 恢复默认入口 | 用户可重录/恢复默认/清除；宠物与托盘入口仍可用 |
| 录制组合键不合法（无修饰键/仅修饰键） | 不调用 IPC（前端拦截） | 内联格式提示，保持原键 | 按 Esc 取消 |
| 快捷键清除 | 注销活动键、存 `''`、`active=null` | 显示“未设置”+ 恢复默认按钮 | 单击宠物/托盘仍可用 |
| 宠物 `setBounds`/`setAlwaysOnTop` 异常 | `try/catch` 记 `logger.warn`，保持原形态/原置顶状态 | 无感（不弹错） | 后续显示路径重新应用几何与置顶 |
| 规则保存校验失败（星期为空/格式错/时段倒置/时点重复） | `validateReminderRuleInput` 失败抛 `ERR_VALIDATION_001` + message | 表单内联显示 message，不关闭表单 | 原规则不变 |
| 规则更新/删除目标不存在 | 抛 `ERR_NOT_FOUND_001`（消息“提醒规则不存在”） | Toast 错误并重新加载列表 | 列表刷新为真实状态 |
| 规则 `fire_times` 或 `weekday_scope` 脏数据 | `parseFireTimes`/`parseWeekdayScope` 容错返回 `[]`/有效子集；不触发即跳过 | 列表按容错结果展示（编辑后保存会规范化） | 不影响其他规则与周汇总 |
| 全部规则停用/删除/时点为空 | `planTick` 无匹配 → `fireReminder=false`；汇总不受影响 | 列表正确显示启停/空状态 | 应用其他功能与周汇总正常 |
| 节假日判断 | `HolidayService.isLegalHoliday(date)` 命中 → 不触发提醒/汇总 | 无提醒（符合预期） | 非节假日按用户星期触发 |
| 多条规则同一时点命中 | `plan.fireReminder=true`、全部 `reminderKeys` 写库、仅一次 `notify` | 一次提醒小窗/通知 | 幂等键防同分钟重复 |
| 提醒通知/汇总生成抛错 | 记 `onError`，不重试不补发（幂等键已消费） | 用户可通过托盘“打开提醒小窗/手动生成汇总”兜底 | 沿用既有至多一次语义 |
| 窗口持久化写失败 | `persist()` 内部 try/catch？现有实现同步写库可能抛错；建议 `persist()` 外层捕获记录 warn 不阻断交互（新增防御） | 功能可用，位置/状态本次会话生效 | 下次启动回退默认/上次成功值 |
| 托盘图标为空 | `icon.isEmpty()` 使用 `nativeImage.createEmpty()`（沿用） | 托盘无图标但菜单可用 | 记录日志；核查 icon.ico 是否打包 |
| 图标资源缺失/打包遗漏 | `appIconImage()` 返回空图；主窗口回退默认图标 | 不影响启动 | 构建验收核对 `extraResources` 与 `files` |
| 规则列表加载失败 | IPC 返回 `ERR_DB_001` | 规则区错误态 + 重试按钮；其他设置项正常 | 可重新进入设置页刷新 |
| 图标/视觉在 DPI/多屏下异常 | 不在运行期自动修复（静态资源） | 人工验收发现后按清单回归 | 任务交付前人工确认三档缩放 |

### 6.11 数据库表 DDL 草案与迁移 SQL

> 本项目为本地 SQLite（`schema_version` 当前 = 1）。`SCHEMA_V1` 不变，新增 `SCHEMA_V2` 追加到 `src/main/db/migrate.ts` 的 `MIGRATIONS` 数组；apply 阶段同步将草案落盘 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/sql/schema-v2.sql`（`paths.ddl_directory`）并在迁移执行前征询用户同意（本地迁移 SQL 在应用启动 `migrate()` 自动执行，人工确认点为确认 `SCHEMA_V2` 与草案一致）。

| 表名 | 用途 | 关键字段 | 约束/索引 | 变更类型 | 证据 |
|---|---|---|---|---|---|
| `reminder_setting` | 待办提醒规则与周汇总固定配置 | 既有：`id` PK, `kind` CHECK, `fire_time` NOT NULL, `weekday_scope` NOT NULL, `enabled` INTEGER DEFAULT 1；新增：`fire_times TEXT NOT NULL DEFAULT '[]'`, `start_time TEXT NOT NULL DEFAULT '00:00'`, `end_time TEXT NOT NULL DEFAULT '23:59'` | 既有 PK；无新增索引（行数极少） | modify | §1.2 #7；补充设计约束 #3 |

**DDL/迁移草案（`SCHEMA_V2`）**

```sql
ALTER TABLE reminder_setting ADD COLUMN fire_times TEXT NOT NULL DEFAULT '[]';
ALTER TABLE reminder_setting ADD COLUMN start_time TEXT NOT NULL DEFAULT '00:00';
ALTER TABLE reminder_setting ADD COLUMN end_time TEXT NOT NULL DEFAULT '23:59';

UPDATE reminder_setting
SET weekday_scope = CASE weekday_scope
  WHEN 'MON_FRI' THEN '1,2,3,4,5'
  WHEN 'FRI' THEN '5'
  ELSE weekday_scope
END
WHERE weekday_scope IN ('MON_FRI', 'FRI');

UPDATE reminder_setting
SET fire_times = '["' || fire_time || '"]'
WHERE kind = 'reminder' AND (fire_times IS NULL OR fire_times = '[]' OR fire_times = '');
```

- 命名/格式约定：`weekday_scope` = 数字 CSV（升序去重，1=周一…7=周日）；`fire_times` = JSON 数组字符串（`HH:mm`，升序去重）；`start_time`/`end_time` = `HH:mm` 24 小时制；日期/时间文本统一与既有本地日历口径一致。
- 种子默认（`seed.ts`）：`reminder_1130`（`weekday_scope='1,2,3,4,5'`、`fire_time='11:30'`、`fire_times='["11:30"]'`、`start_time='00:00'`、`end_time='23:59'`、`enabled=1`）；`reminder_1630`（同上 `16:30`）；`summary_fri_1630`（`kind='summary'`、`weekday_scope='5'`、`fire_time='16:30'`、`fire_times='[]'`、`start_time='00:00'`、`end_time='23:59'`、`enabled=1`）。
- 初始化数据/字典：不涉及新字典；星期数字与标签映射在 `src/shared/reminderRule.ts` 定义。
- 事务/回滚：`migrate.ts` 已把每个 `MIGRATIONS[index]` 包在 `db.transaction` 中，失败整段回滚并保持 `schema_version=1`；备份/损坏库恢复沿用既有 `openDatabase` 行为。

### 6.12 Risks / Trade-offs

| # | 风险 / 取舍 | 影响 | 缓解（Mitigation） |
|---|---|---|---|
| R1 | 全局快捷键注册失败若未保留旧键会导致唤出不可用 | 核心功能失效 | `WidgetShortcutManager` 先注册新键后注销旧键；单测断言失败路径旧键仍注册（`D-TEST-02`） |
| R2 | 宠物“恒置顶”与“不抢焦点”在多条显示路径易互相破坏（如 `show(true)`/`applyState` 仍 focus） | 打断用户输入或宠物被遮挡 | 所有宠物显示路径统一 `showInactive()` + `screen-saver`；`show(focus)` 对 pet 强制降级；单测断言 focus 调用次数 |
| R3 | schema v2 迁移/旧幂等键兼容不足导致升级后重复或漏提醒 | 升级用户被重复打扰/漏提醒 | SQL 回填 + 解析器兼容旧值；幂等键 `fired:date:time:ruleId` 兼容旧键检查；迁移/升级路径单测 |
| R4 | 多规则同时点重复弹通知或幂等键冲突 | 打扰用户/漏提醒 | 按规则键 `fired:date:time:ruleId` + 聚合单次 notify；保存去重校验；单测覆盖多规则同时点与已消费分支 |
| R5 | 图标生成脚本依赖 Electron 离屏渲染，可能在某环境失败或 ICO 小尺寸糊 | 交付阻塞/视觉不达标 | 提供两版 SVG 源码与手工替代回退；人工验收 16/32/125%/150%/200%；任务标注失败即停不静默降级 |
| R6 | 多条件调度（星期/节假日/时段端点/空时点/停用）组合多，边界易错 | 错误时间触发或不触发 | 逻辑抽成纯函数、输入规范化；单测覆盖全部 Scenario 与边界（含 09:00/18:00 端点、空时点、停用、节假日周六） |
| R7 | 自绘宠物/logo 的视觉质量与小尺寸可辨识度主观 | 品牌效果不达预期 | 交付前人工审核；`icon-small.svg` 专为 ≤32px 优化；宠物状态对比截图入人工清单；素材许可说明落盘 |
| R8 | 规则编辑 UI 与后端校验口径漂移 | 用户看到能保存但后端拒绝或反之 | 前后端共用 `src/shared/reminderRule.ts`；失败消息原样展示；单测共享校验函数 |
| R9 | 新增 IPC 通道/DTO 字段漏登记白名单、校验器或组件注入 | 通道被 preload 拒绝/类型错误/运行时报错 | `types.ts` 单点登记（`IPC_CHANNELS` 同步）、`tsc --noEmit`、通道单测与联调；任务逐处列出落点 |
| R10 | `summonedTop` 与 `pinned` 交互语义复杂（唤出后手动取消固定/隐藏再显示/托盘显示） | 置顶行为与用户预期不一致 | 明确状态机（§6.2.2 行为矩阵）；`hide`/`setForm('pet')`/手动 toggle pin 均重置；单测覆盖 |
| R11 | 透明置顶窗口在 Windows 全屏独占应用（游戏）/特殊桌面下仍可能被覆盖 | 局部场景宠物被遮挡 | 规格要求“普通应用窗口最前”，`screen-saver` 已满足；全屏独占列入待确认与人工验收记录（R14/Accepted）；不承诺覆盖独占全屏 |
| R12 | 构建期脚本/资源路径在 dev 与打包态差异导致图标缺失 | 托盘/窗口无图标 | 统一通过 `resourcePath`/`extraResources`；人工验证“无网络安装包”与 tray/window 图标；构建期脚本不接网络 |
| R13 | Windows 快捷方式/托盘图标缓存显示旧图标 | 交付视觉残留 | 人工验收卸载旧版后全新安装；说明栏记录需重启资源管理器/重新登录的兜底，不在代码中强刷系统缓存 |
| R14 | 无新增运行时网络请求被无意破坏（如宠物引入外链素材） | 违反零网络硬约束 | 内联 SVG/本地资源；CSP 不放宽；人工断网验证；代码评审检索远程 URL |

### 6.13 可复用接口清单

**主进程现有可复用方法/模块（本次不重写，仅复用/局部扩展）**

| 归属 | 方法/符号 | 用途 | 调用阶段 |
|---|---|---|---|
| `src/main/windows/widgetWindow.ts` | `WidgetWindowController.getState/show/hide/applyState/setForm/setBounds` 内部几何方法 | 窗口状态与形态切换基础设施 | 主进程实现 |
| `src/shared/petView.ts` | `createPetPointerTracker`、`hasOpenTodos` | 拖拽/单击判定与未完成状态派生 | 渲染层 + 单测 |
| `src/main/ipc/handle.ts` | `handle(channel, validate, fn)` | 统一 IPC 注册与错误信封 | 新增通道 |
| `src/main/ipc/validate.ts` | `validateNoInput`、`validateWidgetShortcut`、`validateSetForm`、`validateWidgetState` | 既有校验器 | 复用/参照 |
| `src/main/repositories/settingRepository.ts` | `get/set/deleteFiredBefore/listReminderSettings` | 配置与提醒行读写、幂等清理 | 复用/扩展 |
| `src/main/services/holidayService.ts` | `isNonWorkday`、`refresh` | 节假日缓存（新增 `isLegalHoliday`） | 调度 |
| `src/main/services/reminderPayloadService.ts` | `build(date)` | 提醒负载（今日新增 + 历史未完成） | 调度触发 |
| `src/main/services/summaryService.ts` | `generate(weekStart, trigger)` | 周五汇总生成 | 调度触发（不变） |
| `src/main/system/eventBus.ts` | `createEventBus()` / `broadcast` | 应用事件广播（`widget:form-changed`、`todo:changed`） | 窗口切换/数据同步 |
| `src/main/utils/resources.ts` | `resourcePath(name)`、`holidayJsonPath()` | 资源路径（新增 `appIconImage`） | 图标/节假日 |
| `src/main/db/migrate.ts` | `migrate(db)` + `MIGRATIONS` | schema 迁移执行器 | 启动 |
| `src/main/db/seed.ts` | `seed(db)` | 默认配置幂等写入 | 启动 |
| `src/shared/dateWeek.ts` | `formatLocalDate`、`hhmm`、`dayOfWeek`、`isFriday`、`addDays`、`todayLocal`、`weekStartOf`、`isWeekend` | 日期时间工具 | 调度/校验 |
| `src/shared/types.ts` | 既有 DTO/通道/事件类型 | IPC 契约单一真源 | 实现/契约 |
| `src/renderer/api/desktop.ts` | `invoke`、`subscribe`、`api.*` 既有方法 | 渲染层 API 封装 | 前端实现 |
| `src/renderer/stores/useSettings.ts` | `load/setWidgetShortcut/...` | 设置页状态 | 前端实现 |
| `src/renderer/components/AppIcon.vue`、`ToastHost.vue`、`toast` | 图标/提示 | UI 复用 | 前端实现 |
| `src/main/system/tray.ts` | `createTray` | 托盘菜单与图标 | 图标同步 |
| `electron-builder.yml` | `win.icon`/`extraResources`/NSIS 配置 | 打包图标 | 资源交付 |
| `tests/unit/*.spec.ts` | 既有 vitest 单测与 Fake `BrowserWindow` | 回归基线 | 测试扩展 |

**新增接口/能力（需实现，非复用）**

- `WidgetShortcutManager`（新建）；`ReminderRuleService`（新建）；`src/shared/reminderRule.ts`、`src/shared/shortcut.ts`（新建）；IPC 通道 `reminder:listRules`/`reminder:saveRule`/`reminder:deleteRule`（新建）；`PetMascot.vue`、`ReminderRulesSection.vue`、`ReminderRuleEditor.vue`（新建）；`scripts/build-icon.mjs`、`resources/icon.svg`、`resources/icon-small.svg`、`resources/ASSETS-LICENSE.md`（新建）。

### 6.14 已澄清项

| 问题 | 结论 | 来源 |
|---|---|---|
| 提醒“时间段”语义 | 每条规则 = 适用星期多选 + 生效时间段起止（HH:mm）+ 提醒时点数组（可增删）；仅当前时间处于时间段内且恰为提醒时点触发一次；不做区间高频轮询；默认保留 11:30/16:30 | proposal 待确认 1、7；`reminder-schedule-config/spec.md`；补充设计约束 #8 |
| 快捷键按下行为 | 隐藏或宠物态 → 展开卡片、置顶并聚焦；卡片态再按 → 收起回宠物；展开即置顶不依赖此前手动 `pinned`；单击宠物仍可展开 | proposal 待确认 2；补充设计约束 #2；`widget-shortcut/spec.md` |
| 宠物素材是否接受合规开源/原创替代 IP 角色 | 接受；采用自绘原创内联 SVG，不使用第三方 IP 素材；素材本地打包、零网络、随仓库留存来源/许可说明 | proposal 待确认 3；补充设计约束 #6；`desktop-pet/spec.md` |
| R1 快捷键范围 | 以设置页现有录制能力为基线完善（冲突/失败提示、恢复默认、录制引导、当前生效展示），不新建独立页面；默认 `CommandOrControl+Alt+W` | proposal 待确认 4；`widget-shortcut/spec.md` |
| 周汇总是否纳入灵活配置 | 仅待办提醒规则可灵活配置；周汇总固定周五 16:30，不提供自由修改入口 | proposal 待确认 5；C-9；`reminder-schedule-config/spec.md` |
| 周末勾选与法定节假日优先级 | 显式勾选的星期（含周六/周日）优先；法定节假日默认仍不提醒（即使勾选该星期） | proposal 待确认 6；补充设计约束 #5；`reminder-schedule-config/spec.md` |
| 宠物“互动”范围 | 保留单击展开与拖拽移动；新增轻量视觉反馈（悬停/按压动画、状态角标）；不做喂食/养成系统 | proposal 待确认 7；`desktop-pet/spec.md` |
| exe logo 是否同步托盘/窗口与是否交付源文件 | 同步托盘与主窗口/任务栏图标；交付 `resources/icon.svg` + `icon-small.svg` 可编辑矢量源文件与 7 尺寸 `icon.ico` | proposal 待确认 8；补充设计约束 #4；`app-icon-branding/spec.md` |
| 提醒规则数据存储格式与时间段字段（proposal #9 / 约束 D1-D2） | 复用 `reminder_setting`，新增 `fire_times`（JSON 数组）、`start_time`/`end_time`；`weekday_scope` 规范为数字 CSV 并兼容旧值；给出 schema v2 迁移 SQL；`fire_time` 保留兼容镜像 | §3 D5/D11、§6.11；补充设计约束 #3 |
| 宠物素材形态与格式（proposal #11 / 约束 D4） | 自绘原创内联 SVG（矢量、无外部文件、无网络），状态与互动由 CSS/属性驱动；不改变 `PET_FORM_SIZE=56` | §3 D4；§1.2 #13 |
| 宠物置顶层级与焦点策略的实现选择（proposal #10 / 约束 D3 部分） | 采用 `screen-saver` 级别；所有宠物显示路径 `showInactive()`；快捷键唤出卡片 `show()+focus()`；全屏独占应用兼容性列入待确认（人工验收记录） | §3 D2/D3；补充设计约束 #1；§6.15 |

### 6.15 待确认项

| # | 问题 | 影响 | 建议确认人 / 验证方式 |
|---|---|---|---|
| PU-1 | Windows 全屏独占应用（如全屏游戏/演示模式）下 `screen-saver` 置顶是否仍能覆盖 | 仅影响非常规全屏独占场景；规格仅要求“普通应用窗口最前” | 产品/人工验收记录（`D-DEC-01`，任务人工验证清单）；若必须覆盖需评估 Win32 置顶钩子，风险高不在本次范围 |
| PU-2 | 新品牌图标与宠物原创视觉的最终美术/文案认可（手写体风格、配色、吉祥物造型细节） | 视觉主观验收不通过会导致返工 | 需求提出者审阅 `resources/icon.svg`/`icon-small.svg`/`PetMascot.vue` 渲染截图（`D-DEC-01`） |
| PU-3 | 宠物与图标资源在 125%/150%/200% 系统缩放下的最终显示观感 | 视觉可用性 | 人工清单逐档核验（`D-TEST-03`/`D-DEC-01`） |
| PU-4 | 规则“时间为空数组”是否允许长期保存（当前设计允许，对应“删除全部时点不触发”） | 仅影响空时点规则的列表展示/保留策略 | 需求提出者复核；设计已按 spec 场景允许空数组，实现按此推进 |
| PU-5 | 规则删除是否需要二次确认弹窗的文案/交互风格 | 轻量交互细节 | 实现按 `window.confirm` 缺省；refine 可微调 |

### 6.16 实现义务 Trace 清单

| Trace ID | 设计义务 | 设计出处 |
|---|---|---|
| D-DB-01 | `reminder_setting` schema v2 列扩展与旧数据回填迁移（`SCHEMA_V2` + `migrate.ts`） | §3 D5/D11、§6.3.1、§6.11 |
| D-DB-02 | `seed.ts` 默认三条配置（周一至周五 11:30/16:30 + 周五汇总固定）适配新列 | §3 D5/D11、§6.3.1、§6.11 |
| D-DAO-01 | `SettingRepository` 行类型扩展与规则 CRUD/查询方法 | §3 D6、§6.3.2 |
| D-SVC-01 | `HolidayService.isLegalHoliday(date)` | §3 D7、§6.3.5 |
| D-SVC-02 | `ReminderRuleService`（list/save/delete + 校验 + 旧列镜像） | §3 D6/D8、§6.3.3 |
| D-SCH-01 | `schedulerLogic` 纯函数（星期解析/时段/时点/节假日/按规则幂等键/聚合/周汇总固定） | §3 D7、§6.3.4 |
| D-SCH-02 | `SchedulerService.tick` 行映射、幂等键消费与单次通知 | §3 D7、§6.3.5 |
| D-SHK-01 | `WidgetShortcutManager`（先注册新键、失败保留旧键、清除、初始化/恢复默认兼容） | §3 D1、§6.2.1 |
| D-SHK-02 | `settings:get`/`settings:setWidgetShortcut` 语义与 `SettingsDTO.widgetShortcutRegistered` | §3 D1、§6.2.3、contracts §2 |
| D-WIN-01 | `WidgetWindowController` 快捷键三态唤出（隐藏/宠物→card 置顶聚焦；card→pet） | §3 D2、§6.2.2 |
| D-WIN-02 | `summonedTop` 与 `pinned` 解耦及重置规则 | §3 D3、§6.2.2 |
| D-WIN-03 | 宠物形态恒 `screen-saver` 置顶、所有宠物显示路径不抢焦点、`skipTaskbar` | §3 D3、§6.2.2 |
| D-WIN-04 | 启动恢复/显隐/托盘路径保持宠物置顶与不抢焦点 | §3 D3、§6.2.2 |
| D-IPC-01 | `types.ts` 新增 `ReminderRuleDTO/Input`、IPC 三通道、`SettingsDTO` 字段 | §3 D6、§6.1、contracts §2 |
| D-IPC-02 | `validate.ts` 校验器 + `channels/reminder.ts` 新通道 + `register.ts` 注入 | §3 D6、§6.3.3、contracts §2 |
| D-UI-01 | `src/shared/reminderRule.ts` 共享校验/常量与 `src/shared/shortcut.ts` | §3 D8、§6.1 |
| D-UI-02 | 设置页快捷键区展示/录制/提示/恢复默认/清除 UX | §3 D1、§6.4.1 |
| D-UI-03 | 设置页提醒规则区 + `ReminderRuleEditor.vue`（增删改启停校验） | §3 D8、§6.4.2 |
| D-UI-04 | `useSettings.ts` 与 `desktop.ts` 扩展（规则加载/保存/删除/提示） | §3 D6/D8、§6.4.2 |
| D-UI-05 | `PetView.vue` 重构 + `PetMascot.vue` 视觉重设计与轻量互动 | §3 D4、§6.4.3 |
| D-RES-01 | `icon.svg`/`icon-small.svg`、`scripts/build-icon.mjs`、7 尺寸 `resources/icon.ico` | §3 D9、§6.5 |
| D-RES-02 | `resources.ts`/`mainWindow.ts`/`tray.ts` 图标同步与 `electron-builder.yml` 核对 | §3 D10、§6.4.4 |
| D-DOC-01 | `resources/ASSETS-LICENSE.md` 素材来源/许可说明（原创声明） | §3 D4、§6.5 |
| D-TEST-01 | 调度/规则校验/迁移/仓储单测 | §3 D12、§6.12 |
| D-TEST-02 | `widgetWindow`（置顶/焦点/三态/`summonedTop`）与 `WidgetShortcutManager` 单测 | §3 D12、§6.2 |
| D-TEST-03 | `petView` 派生单测 + 人工验证清单（含 DPI/离线/图标） | §3 D12、§6.12 |
| D-E2E-01 | E2E 用例清单规范落盘（不自动化脚本） | §3 D12、§6.12 |
| D-DEC-01 | 全屏独占层叠与视觉/DPI 人工验收记录（对应 PU-1~PU-3） | §6.15 |

> 覆盖说明：proposal 4 个 capability 的 12 条验收标准均被上述义务覆盖；specs 中 4 个文件每条 Requirement/Scenario 在 §3 Decisions / §6 详细设计中均有对等条目或 §6.14 闭环；无静默偏离 specs 的决策。
