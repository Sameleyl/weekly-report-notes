# 缺陷诊断报告 — shortcut-pet-reminder-redesign

- 诊断日期：2026-12-17
- 诊断角色：AiDO-代码分析分身（只读分析）
- 诊断对象：`shortcut-pet-reminder-redesign` 关联的两个缺陷
  1. 快捷键按下后组件不展开到最前
  2. 宠物形态不实时置顶
- 诊断方式：静态代码追踪 + 规格基线比对（未运行应用、未修改任何源码）
- 结论基线：
  - [proposal.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/proposal.md)
  - [widget-shortcut/spec.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/specs/widget-shortcut/spec.md)
  - [desktop-pet/spec.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/specs/desktop-pet/spec.md)
  - [补充设计约束（design-constraints）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/补充设计约束（design-constraints）.md)

## 一、结论摘要

| 编号 | 缺陷 | 直接根因 | 严重级别 | 结论 |
| --- | --- | --- | --- | --- |
| D1 | 快捷键按下后组件不展开到最前 | `toggleForm()` 在“可见宠物态”和“隐藏态”均未执行“切为卡片 + 强制置顶 + 聚焦”；`setForm('card')` 仍按历史 `pinned` 决定置顶，并以 `showInactive()` 收尾 | 高 | 已定位，代码路径可确定复现 |
| D2 | 宠物形态不实时置顶 | 宠物形态在窗口创建、几何应用、形态切换三条路径均显式调用 `setAlwaysOnTop(false)`，且 `pinned` 补丁在宠物态被忽略 | 高 | 已定位，与 `desktop-pet` 规格直接冲突 |

两个缺陷均集中在主进程窗口控制器 [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts)，全局快捷键注册入口 [index.ts](file:///d:/utils/周报便签/src/main/index.ts#L142-L153) 的注册、注销和回调绑定本身没有发现根因。

---

## 二、缺陷 D1：快捷键按下后组件不展开到最前

### 2.1 规格要求

[widget-shortcut/spec.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/specs/widget-shortcut/spec.md) 要求：

- 组件处于宠物形态或隐藏状态时按下唤出快捷键：立即展开为卡片形态、置顶并聚焦到最前。
- 卡片形态再次按下快捷键：收起回宠物形态。
- 即使卡片此前未被手动固定（或已取消固定），展开后也必须位于所有普通应用窗口最前并获得输入焦点。

### 2.2 调用链与根因

快捷键注册本身正常：

- [index.ts](file:///d:/utils/周报便签/src/main/index.ts#L149) 将全局快捷键回调绑定为 `widgetWindow.toggleForm()`。
- 问题全部发生在 `toggleForm()` 及其下游分支。

#### 根因 D1-1：可见宠物态按下快捷键时，未强制置顶且未聚焦

调用链：

```
globalShortcut callback
  -> widgetWindow.toggleForm()                 [widgetWindow.ts#L418-L424]
  -> win.isVisible() === true
  -> setForm(state.form === 'pet' ? 'card' : 'pet')
  -> setForm('card')                           [widgetWindow.ts#L371-L416]
```

关键代码位于 [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L391-L399)：

```ts
win.setBounds({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height })
win.setAlwaysOnTop(this.state.pinned, this.state.pinned ? 'screen-saver' : 'normal')
```

以及 [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L413)：

```ts
if (!win.isDestroyed()) win.showInactive()
```

问题点：

1. **未实现“展开即置顶”**：卡片展开时仍使用 `this.state.pinned` 作为置顶开关。默认状态中 `pinned` 为 `false`（[loadState 默认值](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L97-L110)），因此 `setAlwaysOnTop(false, 'normal')` 会把窗口放在普通层级，不能保证位于当前活动窗口之上。
2. **未请求输入焦点**：`setForm()` 收尾固定调用 `showInactive()`。该 API 的语义是“显示但不激活窗口”，不会把卡片带到前台，也不会让卡片内输入框获得键盘焦点，与规格要求的“置顶并聚焦到最前”相反。
3. **置顶状态与持久化状态耦合**：规格要求快捷键唤出卡片时“不依赖此前是否手动固定”，但实现把一次性唤出置顶与用户手动 `pinned` 配置混用，缺少“唤出态强制置顶”的独立分支。

#### 根因 D1-2：隐藏态按下快捷键时，只显示当前形态，未展开为卡片

调用链：

```
widgetWindow.toggleForm()                     [widgetWindow.ts#L418-L424]
  -> win.isVisible() === false
  -> this.show(true)
  -> return
```

对应代码 [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L418-L424)：

```ts
toggleForm(): WidgetStateDTO {
  const win = this.browserWindow()
  if (!win.isVisible()) {
    this.show(true)
    return this.getState()
  }
  return this.setForm(this.state.form === 'pet' ? 'card' : 'pet')
}
```

问题点：

1. **隐藏态没有切换 `form` 为 `card`**：`show(true)` 只会按当前 `state.form` 显示窗口。应用启动后 `restoreOnStartup()` 固定把形态设为 `pet`（[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L427-L431)），因此用户隐藏宠物后按快捷键，只会重新显示宠物，不会展开卡片。
2. **隐藏宠物态显示时再次关闭置顶**：`show()` 在窗口不可见时调用 `applyFormGeometry()`（[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L268-L270)），而 `applyFormGeometry()` 的宠物分支会执行 `win.setAlwaysOnTop(false)`（[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L244-L250)）。
3. 隐藏态 `show(true)` 虽然会走 `win.show(); win.focus()`，但因为没有切换为卡片且宠物态被强制取消置顶，仍不满足“显示并展开为卡片、位于最前并获得焦点”。

### 2.3 D1 影响判断

- 用户感知：按快捷键后可能只看到窗口在任务栏层级下方出现、或被当前活动窗口遮挡；隐藏宠物时按快捷键甚至仍停留在宠物形态。
- 与规格冲突的验收项：验收标准 4、5，以及 `widget-shortcut` 中“宠物形态按快捷键展开并置顶”“隐藏状态按快捷键展开并置顶”“卡片未手动固定时仍置顶展开”三个场景。
- 结论：D1 不是快捷键注册失败，而是窗口状态编排在 `toggleForm()`、`setForm()`、`show()` 三处没有按新语义闭环。

---

## 三、缺陷 D2：宠物形态不实时置顶

### 3.1 规格要求

[desktop-pet/spec.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/specs/desktop-pet/spec.md) 及 [补充设计约束（design-constraints）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/补充设计约束（design-constraints）.md) 要求：

- 宠物形态始终保持置顶，位于所有普通应用窗口之前。
- 置顶级别采用 `screen-saver`，与卡片手动固定置顶保持一致。
- 不抢占输入焦点，不占用任务栏。

### 3.2 根因定位

宠物形态当前不仅“没有开启置顶”，而且在多条路径上被**显式关闭置顶**，属于旧版“浮标态恒非置顶”实现未按新规格更新。

#### 路径一：窗口首次创建时，宠物态未启用置顶

[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L180-L192)：

```ts
alwaysOnTop: !pet && this.state.pinned,
...
// 置顶：使用 screen-saver 级别，可挺过 Win+D「显示桌面」；浮标态恒非置顶。
if (!pet && this.state.pinned) win.setAlwaysOnTop(true, 'screen-saver')
```

- 当 `form === 'pet'` 时，`alwaysOnTop` 计算为 `false`。
- 后续 `if (!pet && ...)` 也不会对宠物调用 `setAlwaysOnTop(true, 'screen-saver')`。
- 注释“浮标态恒非置顶”与本次需求“宠物形态实时置顶”直接相反，说明该处沿用了旧设计口径。

#### 路径二：显示宠物或应用几何约束时，再次强制关闭置顶

[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L240-L260) 中 `applyFormGeometry()` 的宠物分支：

```ts
if (this.state.form === 'pet') {
  ...
  win.setAlwaysOnTop(false)
  ...
}
```

启动恢复（`restoreOnStartup()` 固定 `form = 'pet'` 后调用 `show(false)`）以及托盘/快捷键重新显示隐藏宠物都会经过该分支，因此每次显示都会被明确降级为普通窗口。

#### 路径三：形态切换回宠物时，同样关闭置顶

[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L371-L399) 中 `setForm('pet')` 分支：

```ts
if (form === 'pet') {
  ...
  win.setAlwaysOnTop(false)
  ...
}
```

用户从卡片收起为宠物时也会主动取消置顶，所以宠物即使曾处于高窗口层级，也会立刻失去置顶能力。

#### 路径四：宠物态下 `pinned` 补丁被忽略

[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L314-L316) 与 [widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L361-L363)：

```ts
if (typeof patch.pinned === 'boolean' && !isPet) {
  this.state.pinned = patch.pinned
  persistCards = true
}
...
if (typeof patch.pinned === 'boolean' && !isPet) {
  win.setAlwaysOnTop(this.state.pinned, this.state.pinned ? 'screen-saver' : 'normal')
}
```

- 宠物态下 `pinned` 相关逻辑被 `!isPet` 跳过，既不会改变状态，也不会同步窗口置顶。
- 因此不存在任何“宠物态重新置顶”的补偿路径。

### 3.3 D2 影响判断

- 用户感知：宠物形态创建即非置顶，启动、隐藏后重新显示、卡片收起回宠物等所有路径都会取消置顶，会被任意普通窗口或最大化窗口覆盖。
- 与规格冲突的验收项：验收标准 6，以及 `desktop-pet` 中“被普通应用窗口遮挡时仍位于最前”的场景。
- 结论：D2 是确定性实现缺陷，不是 Windows 层级/全屏应用兼容性问题；当前代码在窗口初始化阶段就决定了宠物不会置顶。

---

## 四、测试覆盖缺口

现有单测 [widgetWindow.spec.ts](file:///d:/utils/周报便签/tests/unit/widgetWindow.spec.ts) 中的 Fake `BrowserWindow` 将关键 API 做成空实现：

- `setAlwaysOnTop(): void {}`（[widgetWindow.spec.ts#L58](file:///d:/utils/周报便签/tests/unit/widgetWindow.spec.ts#L58)）
- `show(): void { this.visible = true }`（[widgetWindow.spec.ts#L91-L93](file:///d:/utils/周报便签/tests/unit/widgetWindow.spec.ts#L91-L93)）
- `showInactive(): void { this.visible = true }`（[widgetWindow.spec.ts#L95-L97](file:///d:/utils/周报便签/tests/unit/widgetWindow.spec.ts#L95-L97)）
- 未记录 `focus()` 调用，也未断言 `alwaysOnTop` 参数。

当前测试只覆盖了形态切换时的宽度污染、浮标位置持久化、位置回退和表单校验，没有覆盖：

1. 快捷键在宠物态展开后是否调用 `setAlwaysOnTop(true, 'screen-saver')` 并聚焦。
2. 快捷键在隐藏态是否切换为 `card` 并置顶聚焦。
3. 宠物态在创建、显示、从卡片切回、启动恢复后是否保持 `alwaysOnTop === true`。
4. 未手动 `pinned` 时卡片被快捷键唤出是否仍置顶。

因此 D1、D2 都会绕过现有单元测试。

---

## 五、建议修复方向（只读分析，未改动源码）

> 以下为修复建议，供后续实现阶段参考；本次诊断未修改任何源码或测试。

### 5.1 针对 D1：统一“快捷键唤出卡片”语义

1. 在 `toggleForm()` 中明确区分动作：
   - 隐藏态：切换/设置为 `card`，显示、强制置顶、聚焦并返回。
   - 可见宠物态：切换为 `card`，强制置顶、聚焦。
   - 可见卡片态：收起回 `pet`（宠物态按 D2 规则保持常驻置顶，不抢焦点）。
2. 增加独立的“唤出置顶”处理，不要复用持久化 `state.pinned`：
   - 快捷键展开卡片时调用 `win.setAlwaysOnTop(true, 'screen-saver')`，并通过 `show()`/`focus()` 激活到最前。
   - 需要保留用户手动 `pinned` 配置时，可在下次收起或显式取消固定时恢复，但唤出当次必须置顶。
3. 隐藏态需要先 `setForm('card')` 或提供带目标形态的显示方法，不能只调用 `show(true)`。
4. `setForm('card')` 是否调用 `showInactive()` 应根据调用来源区分：快捷键唤出使用激活路径，普通渲染层形态切换可继续使用不抢焦点的路径。

### 5.2 针对 D2：宠物形态恒定 `alwaysOnTop: true`（`screen-saver`）

1. `browserWindow()` 创建宠物窗口时固定 `alwaysOnTop: true`，并调用 `win.setAlwaysOnTop(true, 'screen-saver')`。
2. `applyFormGeometry()` 宠物分支将 `win.setAlwaysOnTop(false)` 改为 `win.setAlwaysOnTop(true, 'screen-saver')`。
3. `setForm('pet')` 分支同样改为 `win.setAlwaysOnTop(true, 'screen-saver')`。
4. 核对 `applyState()`：宠物态下不再受 `pinned` 影响；卡片态仍由 `pinned` 控制；从卡片切回宠物时必须重新声明宠物置顶。
5. 宠物显示继续使用 `showInactive()` 等不抢焦点路径，保留 `skipTaskbar: true`，避免满足“置顶”却破坏“不抢输入焦点”。
6. 删除或更新“浮标态恒非置顶”的过时注释，避免后续维护再次按旧语义修改。

---

## 六、建议验证清单

| 编号 | 验证场景 | 预期 |
| --- | --- | --- |
| V1 | 启动应用后观察宠物形态 | 宠物位于其他普通窗口之上，任务栏无按钮，输入焦点不被抢占 |
| V2 | 宠物可见时按全局快捷键 | 立即展开卡片，卡片位于当前活动窗口最前，输入框可输入 |
| V3 | 卡片未手动固定（`pinned=false`）时按快捷键展开 | 仍置顶并聚焦，不依赖 `pinned` |
| V4 | 隐藏组件后按全局快捷键 | 直接以卡片形态显示并置顶聚焦，而不是显示宠物 |
| V5 | 卡片态再次按快捷键 | 收起回宠物，宠物保持 `screen-saver` 置顶且不抢焦点 |
| V6 | 从卡片切回宠物、再次最小化/显示宠物 | 宠物始终置顶 |
| V7 | 切换其他最大化普通应用与宠物重叠 | 宠物仍显示在最上层 |
| V8 | 单测补充断言 | 断言 `setAlwaysOnTop(true, 'screen-saver')`、`focus()` 调用、隐藏态目标形态为 `card` |

---

## 七、诊断声明

- 本次为只读代码分析，未使用 Edit/SearchReplace 修改任何 `src/` 源码、测试或配置。
- 仅新增本诊断报告文件：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md`。
- 未调用 `AskUserQuestion`。
