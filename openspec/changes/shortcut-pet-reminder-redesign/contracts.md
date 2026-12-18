# 接口契约 — shortcut-pet-reminder-redesign

> 档位：Full ｜ design-mode：direct ｜ 变更：`shortcut-pet-reminder-redesign`
> 说明：本项目为单机 Electron 应用（`weekly-report-notes`，`fullstack`），无 HTTP/REST/BFF/CSF。本契约中“接口”= **渲染层 ↔ 主进程 IPC 通道**、**主进程内部公开方法** 与 **本地数据/配置契约**；**serviceCode：N/A（无远程服务，单机 IPC 不走服务码体系）**。所有 IPC 沿用统一信封 `Envelope<T>`，入参经 `validate.ts`/服务层校验。
> 关联设计：[design.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/design.md)
> 代码证据基线：[types.ts](file:///d:/utils/周报便签/src/shared/types.ts)、[handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts)、[preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts)、[validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts)、[settings.ts](file:///d:/utils/周报便签/src/main/ipc/channels/settings.ts)、[reminder.ts](file:///d:/utils/周报便签/src/main/ipc/channels/reminder.ts)、[widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts)、[settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts)

---

## 0. 统一信封与错误码

**响应信封**：

```ts
type Envelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: ErrorCode; message: string; details?: unknown } }
```

**本变更使用/复用错误码**（取自 [errors.ts](file:///d:/utils/周报便签/src/shared/errors.ts)）：

| code | 含义 | 触发场景 |
|---|---|---|
| `ERR_VALIDATION_001` | 字段格式或范围不合法 | 快捷键字符串超长/类型错；规则入参类型错；共享校验失败（星期为空、时间格式非法、结束不晚于开始、时点重复、超过 24 个时点等）；`id` 非字符串/超长 |
| `ERR_NOT_FOUND_001` | 目标不存在 | 更新/删除不存在的提醒规则（消息覆盖为“提醒规则不存在”） |
| `ERR_DB_001` | 数据读写失败 | SQLite 读写异常 |
| `ERR_INTERNAL_001` | 未预期异常 | 通道非法（preload 白名单拒绝）等 |

> 不新增错误码；注册失败通过返回值 `registered:false` 表达而非抛错（保持既有 `settings:setWidgetShortcut` 语义）。

---

## 1. 场景与能力边界

| 能力 | 场景 | 涉及接口/机制 |
|---|---|---|
| `widget-shortcut` | 设置页展示/录制/清除/恢复默认快捷键；保存时新键注册失败保留旧键；重启保持；按下快捷键按三态切换并置顶聚焦 | `settings:get`、`settings:setWidgetShortcut`、`WidgetShortcutManager`（内部）、`widget:setForm`（沿用） |
| `widget-shortcut` / `desktop-pet` | 宠物形态恒 `screen-saver` 置顶、不抢焦点、不占任务栏；启动/显隐/托盘/收起路径一致；卡片唤出置顶与 `pinned` 解耦 | `WidgetWindowController`（内部）、`widget:getState`/`widget:setState`/`widget:setForm`、`widget:form-changed` |
| `desktop-pet` | 原创 SVG 吉祥物视觉、状态区分、悬停/按压轻量互动、保留拖拽/单击/位置持久化 | `PetView.vue`/`PetMascot.vue`（渲染层）、`todo:list` + `todo:changed`（复用）、`widget:setState`（复用） |
| `reminder-schedule-config` | 待办提醒规则列表/新增/编辑/启停/删除；默认规则与旧数据迁移；调度判定（星期多选/时间段/时点/节假日/幂等/不补发） | `reminder:listRules`、`reminder:saveRule`、`reminder:deleteRule`（新增）、`ReminderRuleService`、`SettingRepository`、`schedulerLogic`、`SchedulerService`、`HolidayService.isLegalHoliday` |
| `app-icon-branding` | 品牌 logo 矢量源、多尺寸 ICO、安装包/快捷方式/托盘/主窗口图标一致、本地打包零网络 | 静态资源 `resources/icon.svg`/`icon-small.svg`/`icon.ico`、`scripts/build-icon.mjs`、`resources.ts`/`mainWindow.ts`/`tray.ts`/`electron-builder.yml` |
| 既有能力（不变） | 待办 CRUD、周汇总、系统通知/提醒小窗、托盘、开机自启、组件卡片交互、运行期零网络 | 既有通道与实现复用 |

---

## 2. 接口契约

> 所有通道遵循：`handle(channel, validate, fn)`（[handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts)），统一信封；新增/修改通道需同步 `src/shared/types.ts` 的 `IpcContract`、`IPC_CHANNELS` 与 `preload` 白名单（`preload` 按 `IPC_CHANNELS` 派生自动生效）。

### 2.1 通道 `settings:get`（**修改出参**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `settings:get` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（设置页）→ 主进程 `invoke` |
| 归属 | `channels/settings.ts` → `deps.getSettings`（`index.ts` 装配） |
| 触发 | 设置页加载、保存失败后刷新 |

**入参**：`undefined`（`validateNoInput`）。

**出参 `SettingsDTO`**（既有字段全保留，新增 1 字段）：

| 字段 | 类型 | 可空 | 说明 |
|---|---|---|---|
| `autoLaunch` | `boolean` | 否 | 开机自启状态（不变） |
| `remindersEnabled` | `boolean` | 否 | 待办提醒总开关（不变） |
| `appVersion` | `string` | 否 | 应用版本（不变） |
| `dbPath` | `string` | 否 | 数据库路径（不变） |
| `holidayYears` | `number[]` | 否 | 节假日已覆盖年份（不变） |
| `widgetShortcut` | `string` | 否 | 当前配置的唤出快捷键；从未自定义返回默认 `CommandOrControl+Alt+W`；用户清除后为 `''` |
| `widgetShortcutRegistered` | `boolean` | 否 | **新增**：配置值是否为当前生效快捷键。`widgetShortcut===''`（已清除）时为 `true`；配置非空但启动注册失败时为 `false` |

**错误码**：`ERR_INTERNAL_001`（未预期异常）。

**Apply 约束**：`widgetShortcut` 的语义由“存储值”明确为“配置值（清空为 `''`）”，不得在清除后自动回填默认；`widgetShortcutRegistered` 必须由 `WidgetShortcutManager.isRegistered()` 提供，不得由前端猜测。

---

### 2.2 通道 `settings:setWidgetShortcut`（**修改语义，签名不变**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `settings:setWidgetShortcut` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（设置页录制/恢复默认/清除）→ 主进程 `invoke` |
| 归属 | `channels/settings.ts` → `WidgetShortcutManager.apply()` |
| 触发 | 录制新组合键保存、点击“恢复默认”（传默认值）、点击“清除”（传 `''`） |

**入参**：

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `accelerator` | `string` | 是 | — | 目标快捷键；`''` 表示清除；最大长度 64（`validateWidgetShortcut` trim 后校验） |

**出参**：

| 字段 | 类型 | 可空 | 说明 |
|---|---|---|---|
| `accelerator` | `string` | 否 | 应用后**当前生效**的快捷键。成功=目标值（清除时 `''`）；失败=原生效值（无则 `''`） |
| `registered` | `boolean` | 否 | 操作是否达成期望：成功注册/清除/无变化成功=true；目标键注册失败=false（此时旧键保持有效） |

**错误码**：

| code | 触发条件 |
|---|---|
| `ERR_VALIDATION_001` | `accelerator` 缺失/非字符串/超 64 字符 |
| `ERR_INTERNAL_001` | 未预期异常 |

**副作用与时序（Apply 必须按此顺序）**：

1. `accelerator===''`：若存在活动键则 `globalShortcut.unregister(active)`；写 `app_setting.widget_shortcut=''`；`active=null`；返回 `{accelerator:'', registered:true}`。
2. `accelerator===active`：不做注册/注销；返回 `{accelerator, registered:true}`。
3. 否则：先 `try { globalShortcut.register(accelerator, () => widgetWindow.toggleForm()) } catch { false }`。
   - 返回 false/异常：**不注销旧键、不写配置**；返回 `{accelerator: active ?? '', registered:false}`。
   - 返回 true：若旧活动键存在且不同则 `globalShortcut.unregister(active)`；写 `app_setting.widget_shortcut=accelerator`；`active=accelerator`；返回 `{accelerator, registered:true}`。
4. 任何路径不得出现“旧键已注销且新键未注册”的状态。

**Apply 约束**：不得恢复“先注销旧键再注册新键”的旧实现；前端失败提示必须展示“原快捷键保持不变”并使用返回的 `accelerator` 回写展示值。

---

### 2.3 通道 `reminder:listRules`（**新增**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `reminder:listRules` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（设置页规则区）→ 主进程 `invoke` |
| 归属 | `channels/reminder.ts` → `ReminderRuleService.list()` |
| 触发 | 设置页加载、保存/删除/启停后刷新 |

**入参**：`undefined`（`validateNoInput`）。

**出参**：`ReminderRuleDTO[]`（按最早时点 `fire_time ASC, id ASC` 排序；仅 `kind='reminder'` 行；周汇总不返回）。

`ReminderRuleDTO` 字段：

| 字段 | 类型 | 可空 | 说明 |
|---|---|---|---|
| `id` | `string` | 否 | 规则 ID（默认 `reminder_1130`/`reminder_1630`；新建 UUID） |
| `weekdays` | `number[]` | 否 | 适用星期 1–7（1=周一…7=周日），非空、唯一、升序 |
| `startTime` | `string` | 否 | 生效时间段开始 `HH:mm` |
| `endTime` | `string` | 否 | 生效时间段结束 `HH:mm`，严格晚于 `startTime` |
| `fireTimes` | `string[]` | 否 | 提醒时点 `HH:mm`，唯一、升序、允许为空数组（空=不触发） |
| `enabled` | `boolean` | 否 | 启用状态 |

**错误码**：`ERR_DB_001`（查询失败）、`ERR_INTERNAL_001`。

---

### 2.4 通道 `reminder:saveRule`（**新增**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `reminder:saveRule` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（新增/编辑/启停）→ 主进程 `invoke` |
| 归属 | `channels/reminder.ts` → `ReminderRuleService.save()` |
| 触发 | 规则编辑器保存、规则启用/停用开关切换 |

**入参 `ReminderRuleInput`**：

| 字段 | 类型 | 必填 | 默认 | 说明 |
|---|---|---|---|---|
| `id` | `string` | 否 | — | 缺省=新增（生成 UUID）；提供=更新该规则（必须存在且 `kind='reminder'`） |
| `weekdays` | `number[]` | 是 | — | 1–7 唯一整数数组，长度 ≥1；服务层规范化升序 |
| `startTime` | `string` | 是 | — | `HH:mm`，24 小时制 |
| `endTime` | `string` | 是 | — | `HH:mm`，必须严格大于 `startTime` |
| `fireTimes` | `string[]` | 是 | — | `HH:mm` 数组；允许为空；不得重复；最多 24 个；服务层规范化升序 |
| `enabled` | `boolean` | 是 | — | 是否启用 |

**出参**：`ReminderRuleDTO`（保存后的规范化结果，字段同 §2.3）。

**校验错误（`ERR_VALIDATION_001`，`message` 即用户提示）**：

| 条件 | 提示文案 |
|---|---|
| 星期为空或含非法值 | `请至少选择一个适用星期` / `适用星期必须为 1-7 的整数` |
| 时间格式非法 | `时间格式应为 HH:mm`（覆盖 startTime/endTime/fireTimes） |
| `endTime <= startTime` | `生效时间段结束时间必须晚于开始时间` |
| `fireTimes` 重复 | `提醒时点不能重复` |
| `fireTimes` 超过 24 个 | `每条规则最多设置 24 个提醒时点` |
| `id` 存在但找不到 | `ERR_NOT_FOUND_001`：`提醒规则不存在` |

**副作用与时序**：

1. 校验入参形状（`validateSaveReminderRule`）；2. 调共享 `validateReminderRuleInput` 得规范化值；3. 存在 `id` 时查询并校验 `kind==='reminder'`，否则 `updateReminderRule`；无 `id` 时生成 `randomUUID()` 并 `insertReminderRule`；4. 写库字段：`fire_time = fireTimes[0] ?? ''`（兼容镜像）、`weekday_scope = weekdays.join(',')`、`fire_times = JSON.stringify(fireTimes)`、`start_time`、`end_time`、`enabled = enabled?1:0`；5. 返回重读后的 DTO。不广播事件（调度每次 tick 直接读库）。

**Apply 约束**：允许保存 `fireTimes=[]`（不得修改为“拒绝空时点”）；`fire_time` 仅作兼容镜像，不得作为新调度的时点读取来源。

---

### 2.5 通道 `reminder:deleteRule`（**新增**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `reminder:deleteRule` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（设置页规则区删除）→ 主进程 `invoke` |
| 归属 | `channels/reminder.ts` → `ReminderRuleService.delete()` |
| 触发 | 用户确认删除某条待办提醒规则 |

**入参**：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | `string` | 是 | 规则 ID（≤100 字符） |

**出参**：

| 字段 | 类型 | 可空 | 说明 |
|---|---|---|---|
| `id` | `string` | 否 | 被删除规则 ID |
| `deleted` | `boolean` | 否 | 固定 `true` |

**错误码**：`ERR_VALIDATION_001`（`id` 缺失/非字符串/超长）、`ERR_NOT_FOUND_001`（“提醒规则不存在”）、`ERR_DB_001`。

**Apply 约束**：删除仅限 `kind='reminder'`，不得误删 `summary_fri_1630`（SQL 带 `AND kind='reminder'`）。

---

### 2.6 通道 `widget:setForm`（**沿用，语义澄清**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `widget:setForm` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（PetView 单击展开 / WidgetApp 收起按钮）→ 主进程 `invoke` |
| 归属 | `channels/widget.ts` → `WidgetWindowController.setForm(form)`（默认 `{forceTop:false, focus:false}`） |

**入参**：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `form` | `'pet' \| 'card'` | 是 | 目标形态；非法抛 `ERR_VALIDATION_001` |

**出参**：`WidgetStateDTO`（既有字段：`x/y/width/opacity/visible/pinned/form`，不变）。

**语义变更（Apply 必须实现）**：

- `form==='pet'`：切宠物几何，**恒** `setAlwaysOnTop(true,'screen-saver')`，清 `summonedTop=false`，`showInactive()`（不抢焦点）。
- `form==='card'`（经本通道的常规切换）：`setAlwaysOnTop(state.pinned || summonedTop, 对应级别)`，`showInactive()`；不强制置顶、不聚焦（快捷键唤出不走本通道，主进程直调 `toggleForm`）。
- 切换期间 `switching` 守卫保持，宽度不被污染；失败保持原形态、不广播、返回当前状态。

**错误码**：`ERR_VALIDATION_001`；窗口销毁/几何失败按现状记录日志并返回当前状态（不抛给前端）。

---

### 2.7 通道 `widget:setState`（**沿用，语义澄清**）

| 项 | 内容 |
|---|---|
| 通道/路径 | `widget:setState` |
| serviceCode | N/A（单机 IPC） |
| 方向/调用方 | 渲染层（PetView 拖拽写 `x/y`；WidgetApp 透明度/置顶/隐藏）→ 主进程 `invoke` |
| 归属 | `channels/widget.ts` → `WidgetWindowController.applyState(patch)` |

**入参 `WidgetStatePatch`**：`x`/`y`/`width`/`opacity`（有限数字，可选）、`visible`/`pinned`（布尔，可选）。

**语义补充（Apply 必须实现）**：

- `pinned` 仅在 `form==='card'` 生效；宠物态忽略该补丁（宠物恒置顶，不改变 `state.pinned` 偏好值）。
- 卡片态接收 `pinned` 时同步清除 `summonedTop` 并按 `state.pinned` 设置置顶级别（true→`screen-saver`，false→`normal`）。
- `visible:false`（隐藏）时清除 `summonedTop`；`visible:true` 时若当前 `form==='pet'` 走 `showInactive()`，不抢焦点；卡片态保持既有 `show()+focus()`。
- 浮标坐标仍写 `widget_pet_state`；卡片 `x/y/width/opacity/pinned` 仍写 `widget_state`；`summonedTop` 不持久化。

**出参**：`WidgetStateDTO`；错误码 `ERR_VALIDATION_001`（既有）。

---

### 2.8 通道 `widget:getState` / `widget:openMain`（**沿用，无改动**）

- 入参/出参/错误码保持既有定义；`WidgetStateDTO` 不含 `summonedTop`（仅内部态）。
- `todo:list`/`todo:changed` 等既有通道与事件保持兼容（`todo:list {filter:'open'}` 继续供宠物状态派生）。

### 2.9 应用事件（**沿用，无新增**）

| 事件 | 方向 | payload | 说明 |
|---|---|---|---|
| `widget:form-changed` | 主进程 → 渲染层（`createEventBus` 广播） | `{ form: 'pet' \| 'card' }` | 形态切换成功后广播；快捷键唤出/收起同样触发；`WidgetRoot.vue` 消费切换视图 |
| `todo:changed` | 主进程 → 渲染层 | `{ reason, todoId? }` | 既有；宠物 `hasOpen`/数量与卡片列表刷新 |
| `summary:changed` | 主进程 → 渲染层 | `{ weekStart }` | 既有；不变 |

> 不新增 `reminder:*` 应用事件：规则变更后调度下次 tick 直接读 DB，设置页自行刷新列表；单窗口编辑无需跨窗同步。

### 2.10 OUTBOUND 外部协议字段映射

**N/A（附理由）**：本变更无出站外部协议调用（无 HTTP/SDK/MQ/ESB/网关代发），不涉及外部字段名大小写/映射与“由内层 X 补齐”责任划分。

### 2.11 INBOUND 入站协议字段映射

**N/A（附理由）**：本变更无外部入站协议/回调/推送；所有输入来自本机渲染层 IPC（经 `validate.ts` 与共享校验）或本地 SQLite 数据。

### 2.12 主进程内部接口（非 IPC，测试/实现契约）

| 归属 | 接口/方法 | 入参 | 出参 | 说明/备注 |
|---|---|---|---|---|
| `WidgetShortcutManager` | `init()` | 无 | `{ accelerator, registered }` | 启动读取配置并注册；失败不改写配置、`active=null`、记 warn |
| `WidgetShortcutManager` | `apply(accelerator)` | `string` | `{ accelerator, registered }` | 见 §2.2 时序；先注册新键后注销旧键 |
| `WidgetShortcutManager` | `getConfigured()` / `isRegistered()` / `getActive()` | 无 | 见 design §6.2.1 | `isRegistered`：配置为空视为 true |
| `WidgetWindowController` | `toggleForm()` | 无 | `WidgetStateDTO` | 三态：隐藏→card 置顶聚焦；pet→card 置顶聚焦；card→pet 恒置顶不抢焦点 |
| `WidgetWindowController` | `setForm(form, opts?)` | `form: WidgetForm`；`opts?: {forceTop?: boolean; focus?: boolean}` | `WidgetStateDTO` | IPC 调用默认 opts 为空；内部快捷键唤出用 `{forceTop:true, focus:true}` |
| `ReminderRuleService` | `list()` / `save(input)` / `delete({id})` | 见 §2.3–§2.5 | `ReminderRuleDTO[]` / `ReminderRuleDTO` / `{id, deleted:true}` | 服务层权威校验 |
| `SettingRepository` | `listReminderRuleRows()` / `getReminderSetting(id)` / `insertReminderRule(row)` / `updateReminderRule(row)` / `deleteReminderRule(id)` | 见 design §6.3.2 | 行/受影响行数 | SQL 见 design §6.11 |
| `schedulerLogic` | `parseWeekdayScope` / `serializeWeekdays` / `parseFireTimes` / `isTimeWithinRange` / `planTick` | 见 design §6.3.4 | 解析结果 / `TickPlan` | 纯函数、单测覆盖 |
| `SchedulerService` | `tick(now?)` | `Date` 可选 | 无 | 写 `reminderKeys` → 单次 notify；写 `summaryKey` → generate |
| `HolidayService` | `isLegalHoliday(date)` | `string` | `boolean` | `holidaySet.has(date)` |
| `shared/reminderRule` | `validateReminderRuleInput(input)` | `ReminderRuleInput` | `{ok:true,value}\|{ok:false,message}` | 前后端共用 |
| `shared/petView` | `resolvePetVisual(hasOpen)` | `boolean` | `{variant, statusText}` | 宠物视觉状态派生 |

---

## 3. 数据契约

### 3.1 `reminder_setting` 表（schema v2）

| 字段 | 类型/约束 | 说明 | 变更 |
|---|---|---|---|
| `id` | `TEXT PRIMARY KEY` | 规则/汇总 ID | 不变 |
| `kind` | `TEXT NOT NULL CHECK (kind IN ('reminder','summary'))` | `reminder`=待办提醒规则；`summary`=周汇总固定配置 | 不变 |
| `fire_time` | `TEXT NOT NULL` | `summary` 固定 `'16:30'`；`reminder` 作为兼容镜像 `fireTimes[0] ?? ''`，不参与新调度 | 语义补充 |
| `weekday_scope` | `TEXT NOT NULL` | 数字 CSV：`1=周一…7=周日`，升序去重如 `1,2,3,4,5`；读取层兼容 `MON_FRI`/`FRI`；迁移后统一为 CSV | 语义扩展 |
| `enabled` | `INTEGER NOT NULL DEFAULT 1` | 1=启用，0=停用 | 不变 |
| `fire_times` | `TEXT NOT NULL DEFAULT '[]'` | JSON 字符串数组 `HH:mm`，去重升序；`reminder` 使用；`summary` 为 `'[]'` | **新增** |
| `start_time` | `TEXT NOT NULL DEFAULT '00:00'` | 生效时间段起（`HH:mm`） | **新增** |
| `end_time` | `TEXT NOT NULL DEFAULT '23:59'` | 生效时间段止（`HH:mm`，须 > `start_time`） | **新增** |

**迁移 SQL（`SCHEMA_V2`，与 design §6.11 一致）**：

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

**默认种子（`seed.ts`，`INSERT OR IGNORE` 幂等）**：

| id | kind | fire_time | weekday_scope | fire_times | start_time | end_time | enabled |
|---|---|---|---|---|---|---|---|
| `reminder_1130` | `reminder` | `11:30` | `1,2,3,4,5` | `["11:30"]` | `00:00` | `23:59` | 1 |
| `reminder_1630` | `reminder` | `16:30` | `1,2,3,4,5` | `["16:30"]` | `00:00` | `23:59` | 1 |
| `summary_fri_1630` | `summary` | `16:30` | `5` | `[]` | `00:00` | `23:59` | 1 |

### 3.2 `app_setting` 键契约

| key | 值格式 | 说明 |
|---|---|---|
| `widget_shortcut` | Electron accelerator 字符串或 `''` | 唤出快捷键配置；缺省不存在=默认 `CommandOrControl+Alt+W`；`''`=已清除（不清空键，明确存储空串） |
| `widget_state` | JSON `{x,y,width,opacity,visible,pinned}` | 卡片态持久化（不变；不含 `form`/`summonedTop`） |
| `widget_pet_state` | JSON `{x,y}` | 宠物坐标（不变） |
| `reminders_enabled` | `'1'`/`'0'` | 待办提醒总开关（同时控制提醒与周五汇总，不变） |
| `fired:<YYYY-MM-DD>:<HH:mm>:<ruleId>` | `'1'` | **新增格式**：待办提醒每规则每时点幂等键；日期位于第 7–16 字符，兼容 `deleteFiredBefore` |
| `fired:<YYYY-MM-DD>:<HH:mm>` | `'1'` | **旧格式兼容**：升级前写入的幂等键；调度命中判定同时检查新旧键（旧键存在则抑制该时点所有规则），新版本不再写入 |
| `fired:<YYYY-MM-DD>:summary` | `'1'` | 周汇总幂等键（不变） |
| `schema_version` | `'1'`/`'2'` | 迁移后为 `'2'` |

**清理契约**：`SettingRepository.deleteFiredBefore(cutoffDate)` 保持 `WHERE key LIKE 'fired:%' AND substr(key,7,10) < ?` 不变；新格式键的日期段位必须位于 `fired:` 之后 10 字符（`YYYY-MM-DD`），不得改变前缀结构。

---

## 4. 状态 / 枚举契约

| 枚举/状态 | 取值 | 约束/说明 |
|---|---|---|
| 星期编号 | `1..7` | 1=周一、2=周二、3=周三、4=周四、5=周五、6=周六、7=周日；`weekday_scope` CSV / DTO `weekdays` 均用该编号 |
| `weekday_scope` 兼容值 | `MON_FRI`、`FRI` | 仅读取兼容：`MON_FRI→[1,2,3,4,5]`、`FRI→[5]`；新写入不得再产生 |
| 时间字符串 | `HH:mm` | 正则 `^([01]\d\|2[0-3]):[0-5]\d$`；`startTime < endTime`；时间段为闭区间（含两端） |
| `fire_times` 存储 | JSON 数组字符串 | 元素 `HH:mm`，唯一、升序；允许 `[]` |
| 规则 `enabled` | `boolean`（DTO）/ `1\|0`（DB） | 停用不删除，不参与调度 |
| `kind` | `'reminder' \| 'summary'` | 新增/修改/删除只作用于 `reminder`；`summary` 固定 |
| 窗口形态 `form` | `'pet' \| 'card'` | 内存态、启动恒 `pet`；`widget:form-changed` payload |
| 置顶级别 | `'screen-saver'`（置顶）/ `'normal'`（普通） | 宠物恒 `screen-saver`；卡片按 `summonedTop || pinned` |
| 宠物视觉状态 | `active` / `idle` | `hasOpen=true→active`，否则 `idle` |
| 错误码 | 见 §0 | 不新增 |

---

## 5. 配置契约

| 配置项 | 值 | 落点 | Apply 约束 |
|---|---|---|---|
| 默认唤出快捷键 | `CommandOrControl+Alt+W` | `src/shared/shortcut.ts` `DEFAULT_WIDGET_SHORTCUT`；`index.ts`/`SettingsPage.vue` 引用同一常量 | 禁止两处硬编码不同字面量 |
| 默认待办提醒规则 | 周一至周五 11:30 与 16:30（`reminder_1130`/`reminder_1630`），生效时段 00:00–23:59 | `src/main/db/seed.ts` + 迁移 | 升级后行为与升级前一致 |
| 周汇总规则 | 周五 16:30 固定（`summary_fri_1630`） | seed/迁移；调度逻辑 | 不开放配置入口、不改固定时点 |
| 提醒总开关 | `reminders_enabled` 缺省 `'1'` | 既有 | 关闭同时暂停待办提醒与周五汇总 |
| 目标尺寸清单 | `[16, 24, 32, 48, 64, 128, 256]` | `scripts/build-icon.mjs` | ICO 必须包含全部 7 个尺寸 |
| 图标资源路径 | `resources/icon.ico`；构建配置 `win.icon`、`extraResources`；运行时 `resourcePath('icon.ico')` | `electron-builder.yml`、`resources.ts` | 本地打包；不引入在线资源 |
| 宠物窗口尺寸 | `PET_FORM_SIZE = 56` | `src/shared/types.ts` | 本次不变；视觉在 56×56 内呈现 |
| 渲染层 CSP | `default-src 'self'; img-src 'self' data:` | `index.html`/`widget.html` | 不放宽、不引入外链 |
| 既有依赖版本 | Electron ^45.6.2 / Vue ^3.5.47 / vue-router ^4.6.5 / better-sqlite3 ^13.2.0 / electron-vite ^6.0.0 / vitest ^5.1.2 / TS ^5.9.3 | `package.json` | 不新增运行期依赖；构建期脚本复用 Electron |

---

## 6. 前端契约

### 6.1 `src/renderer/api/desktop.ts`（新增/修改方法）

| 方法 | 签名 | 对应通道 | 说明 |
|---|---|---|---|
| `getSettings` | `() => Promise<SettingsDTO>` | `settings:get` | 返回值新增 `widgetShortcutRegistered` |
| `setWidgetShortcut` | `(accelerator: string) => Promise<{accelerator: string; registered: boolean}>` | `settings:setWidgetShortcut` | 失败不抛错（除非校验/网络信封错误），由调用方根据 `registered` 提示 |
| `listReminderRules`（新增） | `() => Promise<ReminderRuleDTO[]>` | `reminder:listRules` | 加载规则列表 |
| `saveReminderRule`（新增） | `(input: ReminderRuleInput) => Promise<ReminderRuleDTO>` | `reminder:saveRule` | 保存新增/更新（含启停） |
| `deleteReminderRule`（新增） | `(id: string) => Promise<{id: string; deleted: true}>` | `reminder:deleteRule` | 删除规则 |
| 既有 `setForm` / `setWidgetState` | 不变 | `widget:setForm` / `widget:setState` | 语义按 §2.6/§2.7 |

### 6.2 `useSettings.ts` 状态与动作（修改）

| 成员 | 类型/签名 | 行为 |
|---|---|---|
| `state.reminderRules` | `ReminderRuleDTO[]` | 默认 `[]` |
| `state.savingRule` | `boolean` | 规则保存/删除/启停进行中 |
| `state.ruleError` | `string \| null` | 规则列表加载失败或最近一次保存校验错误文案 |
| `load()` | `Promise<void>` | 并行 `getSettings` + `listReminderRules`；规则加载失败不阻断设置页其余内容渲染 |
| `loadReminderRules()` | `Promise<void>` | 重新拉取规则列表并更新 state |
| `saveReminderRule(input)` | `Promise<{ok: boolean; message?: string}>` | 调 `api.saveReminderRule`；`AppError` 返回 `{ok:false,message}`（校验类不弹 Toast）；成功后 `loadReminderRules()` |
| `deleteReminderRule(id)` | `Promise<boolean>` | 调 `api.deleteReminderRule`；成功 toast “规则已删除”并刷新；`ERR_NOT_FOUND_001` 时刷新列表并报错 |
| `setWidgetShortcut(accelerator)` | 既有返回 `{registered}`，内部同步 `settings.widgetShortcut`/`widgetShortcutRegistered` | 用返回 `accelerator` 回写展示；失败 Toast “快捷键注册失败，可能已被其他程序占用，原快捷键保持不变” |

### 6.3 组件契约（新增/修改）

| 组件 | props | emits / 行为 | 契约约束 |
|---|---|---|---|
| `ReminderRulesSection.vue`（新增） | 无（使用 `useSettings` store；也可显式接收 `rules/saving` 与回调，实现二选一但需单测/手工可验证） | 点击“新增规则”→ 编辑态 `initial=undefined`；编辑→ `initial=rule`；启用开关→ `saveReminderRule({...rule, enabled: next})`；删除→ `window.confirm` 后 `deleteReminderRule(id)` | 空列表显示空态；保存/删除后刷新列表；错误内联展示 |
| `ReminderRuleEditor.vue`（新增） | `initial?: ReminderRuleDTO` | `@save: (input: ReminderRuleInput) => void`；`@cancel: () => void` | 默认值：weekdays `[1,2,3,4,5]`、`startTime='00:00'`、`endTime='23:59'`、`fireTimes=[]`、`enabled=true`；保存前调用 `validateReminderRuleInput`，失败内联显示 message；星期按钮 `aria-pressed`；时点添加/删除；不直接调用 IPC（由父组件/ store 调） |
| `PetView.vue`（修改） | 无 | 保留拖拽（阈值 4px、节流 16ms、抬起补最终位置）与单击 `api.setForm('card')`；`openCount` 来自 `todo:list {filter:'open'}` 且订阅 `todo:changed`；hover/pressed 状态传 `PetMascot` | 根 `role="button"`、`tabindex="0"`、`aria-label` 含“单击展开、拖动可移动”；键盘 Enter/Space 展开 |
| `PetMascot.vue`（新增） | `{ hasOpen: boolean; hovered: boolean; pressed: boolean }`（可选 `count?: number` 角标） | 纯展示 | 内联原创 SVG；状态/动画按 `resolvePetVisual`；`prefers-reduced-motion` 降级；无外部资源；不改变待办数据 |
| `SettingsPage.vue`（修改） | 无 | 快捷键行增加未生效提示/恢复默认；规则区使用 `ReminderRulesSection`；移除原静态“提醒时间 11:30/16:30”行；更新 intro/副标题文案 | 保留既有开机自启/总开关/节假日导入/数据与版本/退出区域功能不变 |
| `WidgetRoot.vue` / `WidgetApp.vue` | 无改动 | 继续消费 `widget:form-changed`；卡片“收起”按钮仍调 `api.setForm('pet')` | 切换不重建实例、数据不重置（现状保持） |

### 6.4 前端交互约束（对齐 specs）

- 录制状态：点击“修改”进入；`keydown` 捕获；`Escape` 退出且原快捷键不变；无修饰键/仅修饰键 → 内联提示且保持录制状态；有效组合保存。
- 展示：当前生效快捷键（清空显示“未设置”）；未生效时展示失败提示；恢复默认按钮在“非默认值”或“未生效”时可见。
- 规则列表：展示适用星期、时间段、时点、启用状态；新增/编辑/启停/删除全部可用；未选星期/时间格式错/结束不晚于开始/时点重复时阻止保存并显示明确提示、原规则不变。
- 宠物：状态（有/无未完成）可区分且实时更新；悬停/按压有可见反馈；拖拽不误触发展开；单击展开；不引入养成玩法。
- 敏感信息：不涉及；规则/待办数据仅本地展示。

---

## 7. Apply 阶段不得改变的设计决策

1. 快捷键注册必须先注册新键、成功后再注销旧键；失败保留旧键且不写配置（§2.2、D1、R1）。
2. 快捷键唤出卡片必须强制 `screen-saver` 置顶且 `show()+focus()`，不依赖 `state.pinned`；`summonedTop` 仅内存态、随 `hide`/`setForm('pet')`/手动 `pinned` 切换重置（§2.6、§2.7、D2/D3）。
3. 宠物形态所有显示路径必须 `alwaysOnTop(true,'screen-saver')` 且 `showInactive()`，任何路径不得对宠物 `focus()`；保持 `skipTaskbar:true` 与 `PET_FORM_SIZE=56`（§2.6、§2.7、D3、D4）。
4. 提醒规则复用 `reminder_setting` 单表；新增 `fire_times`/`start_time`/`end_time`；`weekday_scope` 新写入为数字 CSV 并兼容旧值；`fire_time` 对 reminder 仅作兼容镜像；不新建规则表（§3.1、D5、D11）。
5. 默认规则保留 `reminder_1130`/`reminder_1630`（周一至周五），周汇总固定 `summary_fri_1630`（周五 16:30），不开放周汇总配置（§3.1、§5、C-9）。
6. 规则校验：星期非空、`HH:mm` 格式、`endTime > startTime`、时点不重复且最多 24 个、**允许空 `fireTimes`**、`enabled` 必填；前后端共用 `validateReminderRuleInput`（§2.4、D8）。
7. 调度判定：法定节假日（`isLegalHoliday`）优先于自定义星期；时间段闭区间；每规则幂等键 `fired:<date>:<time>:<ruleId>` 且日期段位保持第 7–16 字符；兼容检查旧键 `fired:<date>:<time>`；多条规则同一时点只通知一次；汇总保持固定周五 16:30 且 60 天清理 SQL 不变（§3.2、D7、D11）。
8. 规则写入/删除/启停不新增应用广播事件；成功/失败由 IPC 返回与前端刷新承担（§2.9、D6）。
9. 品牌图标以 `resources/icon.svg` + `icon-small.svg` 为源，`scripts/build-icon.mjs` 产出 7 尺寸 `resources/icon.ico`；主窗口/托盘/安装包统一经同一图标；资源本地打包、运行期零网络（§5、D9/D10）。
10. 宠物视觉为自绘原创内联 SVG，不引入第三方 IP 素材/在线资源；`resources/ASSETS-LICENSE.md` 必须存在（§5、D4、D-DOC-01）。
11. 新 IPC 通道 `reminder:listRules`/`reminder:saveRule`/`reminder:deleteRule` 必须在 `types.ts` 单点登记（`IpcContract`/`IPC_CHANNELS`）、`validate.ts` 校验、`channels/reminder.ts` 注册、`register.ts` 注入（§2.3–§2.5、D6）。
12. 测试必须更新既有 `tests/unit/*.spec.ts` 并覆盖 D1/D2/D3/D7 的关键断言；E2E 仅出清单不自动化脚本（D12）。

---

## 8. Trace 引用

| Trace ID | 契约章节 | Apply 约束（摘要） |
|---|---|---|
| D-SHK-01 | §2.2、§2.12、§7-1 | `WidgetShortcutManager` 注册顺序与失败保留；单测覆盖 |
| D-SHK-02 | §2.1、§2.2、§3.2、§6.2 | `SettingsDTO.widgetShortcutRegistered` 语义；清除写 `''` |
| D-IPC-01 | §2.3–§2.5、§6.1 | `types.ts` DTO/通道/白名单同步 |
| D-IPC-02 | §2.3–§2.5、§0 | `validate.ts` + `channels/reminder.ts` + `register.ts` |
| D-DB-01 | §3.1、§3.2、§5 | `SCHEMA_V2` 迁移与回填；`schema_version=2` |
| D-DB-02 | §3.1、§5 | seed 默认三行新列 |
| D-DAO-01 | §2.12、§3.1 | 仓储 CRUD SQL 与行类型 |
| D-SVC-01 | §2.12 | `HolidayService.isLegalHoliday` |
| D-SVC-02 | §2.4、§2.5、§4、§7-6 | 服务校验/规范化/旧列镜像/不存在错误 |
| D-SCH-01 | §2.12、§3.2、§7-7 | 纯函数判定、旧键兼容、聚合、汇固定 |
| D-SCH-02 | §2.12、§3.2、§7-7 | tick 映射、写键、单次通知、清理兼容 |
| D-WIN-01 | §2.6、§2.9、§7-2 | 三态唤出与 focus/top 分流 |
| D-WIN-02 | §2.7、§7-2 | `summonedTop` 与 `pinned` 解耦/重置 |
| D-WIN-03 | §2.6、§2.7、§7-3 | 宠物恒 `screen-saver` + 不抢焦点 + `skipTaskbar` |
| D-WIN-04 | §2.7、§7-3 | 启动恢复/托盘/显隐路径一致 |
| D-UI-01 | §7-6 | 共享校验/常量模块 |
| D-UI-02 | §6.2、§6.3、§6.4 | 设置页快捷键展示/录制/提示/恢复默认 |
| D-UI-03 | §2.3–§2.5、§6.3、§6.4 | 规则列表/编辑器/启停/删除/校验 |
| D-UI-04 | §6.1、§6.2 | `desktop.ts` + `useSettings` 扩展 |
| D-UI-05 | §6.3、§6.4 | `PetView`/`PetMascot` 视觉与互动 |
| D-RES-01 | §5、§7-9 | SVG 源 + 构建脚本 + 7 尺寸 ICO |
| D-RES-02 | §5、§7-9 | `resources.ts`/`mainWindow`/`tray`/builder 一致 |
| D-DOC-01 | §5、§7-10 | 原创/许可说明文件 |
| D-TEST-01/02/03 | §7-12 | 单测/人工验证覆盖 |
| D-E2E-01 | §7-12 | E2E 用例清单规范落盘 |
| D-DEC-01 | §9 | 人工验收记录与待确认闭环 |

---

## 9. TODO / 待确认项

| # | 待确认项 | 影响 | 契约处理 |
|---|---|---|---|
| PU-1 | Windows 全屏独占应用下 `screen-saver` 置顶是否被覆盖 | 仅非“普通应用窗口”场景；规格未强制 | 不在接口契约中承诺；人工验收记录（D-DEC-01） |
| PU-2 | 新 logo 与宠物原创造型的美术/文案最终认可 | 视觉返工风险 | 交付后由需求提出者审阅；接口/结构不变 |
| PU-3 | 125%/150%/200% 缩放下宠物/图标显示观感 | 视觉可用性 | 人工验证清单逐档验收 |
| PU-4 | 规则允许保存空 `fireTimes` 是否被最终产品接受（当前按 spec 场景允许） | UI 空时点规则保留策略 | 契约按“允许空数组”固化；若产品改口径需同步改 §2.4 与调度测试 |
| PU-5 | 规则删除二次确认文案/弹窗样式 | 交互细节 | 先用 `window.confirm`；不改变契约 |

> 上述待确认项均不阻塞编码（无接口签名/数据结构依赖其变更）；实现按当前设计默认值推进并在交付说明中复核。
