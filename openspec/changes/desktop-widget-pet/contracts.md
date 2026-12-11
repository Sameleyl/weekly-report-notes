# 接口契约 — desktop-widget-pet

> 档位：Full ｜ design-mode：direct ｜ 变更：`desktop-widget-pet`
> 说明：本项目为单机 Electron 应用，无 HTTP/REST，对外"接口"= **渲染层 ↔ 主进程 IPC 通道** + **主进程 → 渲染层应用事件**。所有 IPC 走统一信封 `Envelope<T>`，参数经 `validate.ts` 校验。
> 关联设计：[design.md](file:///d:/utils/周报便签/openspec/changes/desktop-widget-pet/design.md)
> 证据基线：[types.ts](file:///d:/utils/周报便签/src/shared/types.ts)、[widget.ts 通道](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts)、[validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts)、[preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts)

---

## 0. 统一信封与错误码

**响应信封**（`Envelope<T>`）：

```ts
type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string; details?: unknown } }
```

**本位变更涉及的错误码**（取自 [errors.ts](file:///d:/utils/周报便签/src/shared/errors.ts#L1-L10)）：

| code | 含义 | 触发 |
|------|------|------|
| `ERR_VALIDATION_001` | 字段格式或范围不合法 | `form` 非 `'pet'/'card'`、数值非有限数 |
| `ERR_INTERNAL_001` | 操作失败 | 通道非法（preload 白名单拒绝）、未预期异常 |

> 无新增错误码；复用既有体系。

---

## 1. 通道 `widget:setForm`（**新增**）

- **路径/通道**：`widget:setForm`
- **方向**：渲染层 → 主进程（`invoke`）
- **触发**：点击浮标（`pet→card`）、点击卡片"收起"按钮（`card→pet`）
- **归属**：[channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts) → `WidgetWindowController.setForm()`

### 入参

| 字段 | 类型 | 必填 | 默认 | 说明 |
|------|------|------|------|------|
| `form` | `'pet' \| 'card'` | 是 | — | 目标形态；非法值抛 `ERR_VALIDATION_001` |

### 出参 `WidgetStateDTO`

| 字段 | 类型 | 可空 | 说明 |
|------|------|------|------|
| `form` | `'pet' \| 'card'` | 否 | 切换后的当前形态（单一真源） |
| `visible` | `boolean` | 否 | 当前是否可见 |
| `x` / `y` | `number` | 否 | 卡片位置（卡片态有效） |
| `width` | `number` | 否 | 卡片宽度（260–560） |
| `opacity` | `number` | 否 | 卡片背景不透明度 40–100 |
| `pinned` | `boolean` | 否 | 是否置顶（仅卡片态可置顶；浮标恒非置顶） |

### 错误码

| code | 触发条件 |
|------|----------|
| `ERR_VALIDATION_001` | `form` 缺失或不是 `'pet'/'card'` |
| `ERR_INTERNAL_001` | 窗口已销毁导致 `setBounds` 失败时保持原形态并返回当前状态（不抛给前端） |

### 副作用与时序

1. 设置 `switching=true` 守卫 → 缓存 `cardBounds`（卡片→浮标时）→ 切换窗口约束/尺寸/置顶 → 更新内存 `form`。
2. `persist()` 仅落 `x/y/width/opacity/visible/pinned`，**不落 `form`**（D2）。
3. 广播事件 `widget:form-changed {form}`（见 §4）。
4. `switching=false`，返回最新 `WidgetStateDTO`。

---

## 2. 通道 `widget:getState`（**扩展出参**）

- **路径/通道**：`widget:getState`
- **方向**：渲染层 → 主进程（`invoke`）
- **触发**：`WidgetRoot.vue` 挂载时取初始 `form`/`visible`
- **归属**：[channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts#L12)

### 入参

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| （无） | `undefined` | — | `validateNoInput` |

### 出参 `WidgetStateDTO`

同上 §1 出参表；**本变更新增字段 `form`**（旧字段结构不变，向后兼容——旧调用方忽略新增字段）。

### 错误码

| code | 触发条件 |
|------|----------|
| `ERR_INTERNAL_001` | 未预期异常 |

---

## 3. 通道 `widget:setState`（**沿用，语义不变**）

- **路径/通道**：`widget:setState`
- **方向**：渲染层 → 主进程（`invoke`）
- **触发**：浮标拖拽写 `x/y`；卡片不透明度/置顶/显隐
- **归属**：[channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts#L13) → `applyState()`
- **契约状态**：**不改动**。`form` **不**由此通道承载（见 §1 说明）。浮标拖拽复用其 `x/y` 数值写入。

### 入参 `WidgetStatePatch`

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `x` | `number` | 否 | 有限数字；浮标/卡片按当前 form 分流持久化（D4） |
| `y` | `number` | 否 | 有限数字；同上 |
| `width` | `number` | 否 | 有限数字；卡片宽度钳制 260–560 |
| `opacity` | `number` | 否 | 有限数字；钳制 40–100 |
| `visible` | `boolean` | 否 | 显隐（保持当前 form） |
| `pinned` | `boolean` | 否 | 置顶（仅卡片态） |

### 出参

`WidgetStateDTO`（同上）。

### 错误码

| code | 触发条件 |
|------|----------|
| `ERR_VALIDATION_001` | 数值字段非有限数字 / `visible`/`pinned` 非布尔 |

---

## 4. 应用事件 `widget:form-changed`（**新增**）

- **路径/事件名**：`widget:form-changed`
- **方向**：主进程 → 渲染层（`webContents.send` 经 `createEventBus` 广播）
- **触发**：任何形态切换成功后（由 `widget:setForm` 或全局快捷键 `toggleForm()` 引发）
- **归属**：`APP_EVENTS` 白名单新增；[eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts) 广播；preload `on/off` 白名单自动生效

### 入参（payload）

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `form` | `'pet' \| 'card'` | 是 | 切换后的最终形态（主进程为单一真源） |

### 出参

无（渲染层订阅回调，无返回值）。

### 消费方

- `WidgetRoot.vue`：`subscribe('widget:form-changed', ({form}) => form.value = form)`，据此切 `PetView`/`WidgetApp`。
- 主窗口 / 提醒小窗渲染层：不订阅此事件，忽略即可（广播无副作用）。

### 错误/兜底

| 场景 | 处理 |
|------|------|
| 某窗口已销毁 | `eventBus` 逐窗 try/catch 跳过（既有行为） |
| 渲染层未订阅 | 仅不响应，无异常 |

---

## 5. 复用通道 `todo:list`（**沿用，无改动**）

- **路径/通道**：`todo:list`
- **方向**：渲染层 → 主进程（`invoke`）
- **触发**：浮标圆点计算 `hasOpen`；订阅 `todo:changed` 后重算
- **归属**：[channels/todo.ts](file:///d:/utils/周报便签/src/main/ipc/channels/todo.ts) → `TodoService.list`（[todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L80-L90)）

### 入参 `TodoListInput`

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `filter` | `'day' \| 'open' \| 'all'` | 是 | 浮标固定用 `'open'` |
| `date` | `string` (YYYY-MM-DD) | 否 | `filter='day'` 时必填；浮标不传 |
| `status` | `'open' \| 'done'` | 否 | 仅 `filter='all'` 生效 |

### 出参

`TodoDTO[]`（`[{id,content,status,todoDate,createdAt,updatedAt,completedAt}]`）；浮标仅取 `length>0`。

### 错误码

| code | 触发条件 |
|------|----------|
| `ERR_VALIDATION_001` | `filter` 非法 / `filter=day` 缺 `date` |
| `ERR_DB_001` | 查询失败 |

---

## 6. 契约变更汇总（供 tasks / apply 对照）

| 类型 | 标识 | 变更 |
|------|------|------|
| 通道 | `widget:setForm` | 新增 |
| 通道 | `widget:getState` | 出参新增 `form` |
| 通道 | `widget:setState` | 不变（复用拖拽 x/y） |
| 事件 | `widget:form-changed` | 新增（`APP_EVENTS` 白名单） |
| DTO | `WidgetStateDTO` | 新增 `form: 'pet'\|'card'` |
| 通道 | `todo:list` | 不变（复用） |

**落地点**（apply 时需同步修改）：
- [types.ts](file:///d:/utils/周报便签/src/shared/types.ts)：`WidgetStateDTO` 加 `form`；`IpcContract` 加 `widget:setForm`；`IPC_CHANNELS` 加 `'widget:setForm'`；`APP_EVENTS` 加 `'widget:form-changed'`。
- [validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts)：新增 `validateSetForm`。
- [channels/widget.ts](file:///d:/utils/周报便签/src/main/ipc/channels/widget.ts)：注册 `widget:setForm`；`WidgetChannelDeps` 加 `setForm`。
- [register.ts](file:///d:/utils/周报便签/src/main/ipc/register.ts)：注入 `setForm`。
- [preload/index.ts](file:///d:/utils/周报便签/src/preload/index.ts)：白名单自动生效（无需改逻辑）。
- [desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts)：`api.setForm(form)`。
