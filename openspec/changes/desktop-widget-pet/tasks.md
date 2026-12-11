# 实现任务 — desktop-widget-pet

> 档位：Full ｜ design-mode：direct ｜ 变更：`desktop-widget-pet`
> 上游：[design.md](file:///d:/utils/周报便签/openspec/changes/desktop-widget-pet/design.md) + [contracts.md](file:///d:/utils/周报便签/openspec/changes/desktop-widget-pet/contracts.md)
> `Trace:` 指向 design 的决策 D-* 与契约条目；每个 task 必可反溯 D-*（Design Trace Matrix 见文末）。
> 代码路径前缀：`./`（单仓库 `weekly-report-notes`，源码根 `src/`）。

---

## 1. 契约与类型（主进程 ↔ 渲染层）

- [x] **T1** 在 `src/shared/types.ts` 为 `WidgetStateDTO` 增加 `form: 'pet' | 'card'`；`IpcContract` 增加 `'widget:setForm': { input: { form: 'pet'|'card' }; output: WidgetStateDTO }`；`IPC_CHANNELS` 增加 `'widget:setForm'`；`APP_EVENTS` 增加 `'widget:form-changed'`，并补充事件 payload 类型 `{ form: 'pet'|'card' }`。
  `Trace: D2, D7, 契约§1/§2/§4/§6`
- [x] **T2** 在 `src/main/ipc/validate.ts` 新增 `validateSetForm(payload)`：校验 `form ∈ {'pet','card'}`，非法抛 `AppError(ERR_VALIDATION_001)`。
  `Trace: D7, 契约§1(错误码)`
- [x] **T3** 在 `src/main/ipc/channels/widget.ts` 注册 `handle('widget:setForm', validateSetForm, (input) => deps.setForm(input.form))`；扩展 `WidgetChannelDeps` 增加 `setForm`。
  `Trace: D7, 契约§1`
- [x] **T4** 在 `src/main/ipc/register.ts` 的 `registerWidgetChannels` 注入 `setForm: (form) => deps.widget.setForm(form)`。
  `Trace: D7, 契约§6`
- [x] **T5** 在 `src/renderer/api/desktop.ts` 的 `api` 增加 `setForm: (form) => invoke('widget:setForm', { form })`。（preload 白名单由 `IPC_CHANNELS` 自动生效，无需改 preload 逻辑，仅验证 `widget:form-changed` 可被 `on` 订阅。）
  `Trace: D7, 契约§6`

## 2. 主进程窗口形态与持久化

- [x] **T6** 在 `src/main/windows/widgetWindow.ts` 的 `WidgetWindowController` 增加内存态 `form: 'pet'|'card'`、`switching: boolean`、`cardBounds`；构造/`loadState` 初始化 `form='pet'`，实现 `getState()` 返回含 `form` 的 `WidgetStateDTO`；`persist()` 不写 `form`。
  `Trace: D2, D1`
- [x] **T7** 实现 `setForm(form)`：加入 `switching` 守卫；`card→pet` 先缓存 `cardBounds`、`setResizable(false)`、`setMinimumSize(PET,PET)`、`setMaximumSize(PET,PET)`、`setAlwaysOnTop(false)`、`setBounds(浮标点,PET,PET)`；`pet→card` 解除最大尺寸、`setMinimumSize(260,220)`、`setResizable(true)`、`setBounds(cardBounds ?? 默认)`、按 `state.pinned` 恢复置顶；更新 `form`、广播 `widget:form-changed`、`showInactive()`、返回最新状态。常量 `PET_SIZE` 集中定义。
  `Trace: D1, D8, D4, 契约§1`
- [x] **T8** 实现 `toggleForm()`：隐藏态按当前 `form` 显示并 focus；可见态在 `pet↔card` 间 `setForm` 切换。
  `Trace: D6, D1`
- [x] **T9** 新增浮标位置持久化：键 `widget_pet_state`（`{x,y}`）读写与容错；`move` 事件按当前 `form` 分流（pet→写 `widget_pet_state`，card→写 `widget_state.x/y`）；`resize` 事件仅在 `form==='card'` 且非 `switching` 时持久化 `width`；新增 `resolvePetPosition()`：用 `screen.getAllDisplays()` 校验可见性，越界回退主屏 `workArea` 可见点。
  `Trace: D4, D9`
- [x] **T10** 改造 `show()/restoreOnStartup()`：`show()` 依据当前 `form` 摆放尺寸/约束后 `showInactive()`；`restoreOnStartup()` 启动时恒 `form='pet'` 并 `show(false)`（不抢焦点）。
  `Trace: D10, D2`

## 3. 主进程集成（快捷键 / 托盘）

- [x] **T11** 在 `src/main/index.ts` 的 `applyWidgetShortcut` 注册回调由 `widgetWindow.show(true)` 改为 `widgetWindow.toggleForm()`；其余注册/注销/失败告警逻辑不变。
  `Trace: D6, 契约§4`
- [x] **T12** 校验托盘 `createTray` 的 `getWidgetVisible/toggleWidget` 在浮标/卡片下均保持当前形态（`toggleWidget(true)` 走 `show()` 按 form 呈现）；如 `refreshWidgetVisibility` 无需改则仅验证。
  `Trace: D10`

## 4. 渲染层形态视图

- [x] **T13** 新增 `src/renderer/WidgetRoot.vue`：持有 `form`（初始来自 `api.getWidgetState().form`），订阅 `widget:form-changed` 更新 `form`；`form==='pet'` 渲染 `PetView`，否则渲染既有 `WidgetApp`（用 `v-show` 保留卡片实例，切换不重建）。修改 `src/renderer/widget.ts` 挂载 `WidgetRoot`。
  `Trace: D1, D7, 契约§4`
- [x] **T14** 新增 `src/renderer/PetView.vue`：容器固定 `PET_SIZE`；展示 `todo` 文字 + 状态圆点（`hasOpen` 点亮/置灰，按 PU-2 缺省置灰）；`onMounted` 调 `api.listTodos({filter:'open'})` 算 `hasOpen`，订阅 `todo:changed` 重算；指针事件状态机（`pointerdown/move/up` + 4px 阈值）区分拖拽（`api.setWidgetState({x,y})` 移动，移动节流）与单击（`api.setForm('card')`）。
  `Trace: D3, D5, 契约§5`
- [x] **T15** 在 `src/renderer/WidgetApp.vue` 头部操作区新增"收起"按钮（图标按 PU-3 缺省，复用 `AppIcon`），点击 `api.setForm('pet')`；不改变既有卡片其余交互与数据逻辑。
  `Trace: D7, D1`

## 5. 测试与验证

- [x] **T16** 单元测试（vitest）：`WidgetWindowController` 的 `setForm` 切换后 `widget_state.width` 不被浮标尺寸污染（`switching` 守卫）；`resolvePetPosition` 越界坐标回退主屏可见点；`validateSetForm` 合法/非法输入。Mock `screen`/`BrowserWindow`。
  `Trace: D4, D9, R1, R6`
- [x] **T17** 单元测试（vitest）：`PetView` 的 `hasOpen` 派生（open 列表非空/空）与点击 vs 拖拽阈值分支（Mock `api`）。
  `Trace: D3, D5`
- [x] **T18** 人工验证清单（不自动化 E2E）：① 启动默认浮标；② 有/无未完成圆点切换 + 主窗口增删改后实时同步；③ 点浮标展开、卡片"收起"收回、快捷键来回切换，切换后待办不丢；④ 浮标拖动后重启恢复、拔显示器后回主屏；⑤ 托盘隐藏后浮标消失、重现保持形态、关主窗口浮标驻留、托盘退出消失；⑥ 浮标非置顶可被覆盖。
  `Trace: specs 全 Scenario, D1/D3/D5/D9/D10`

---

## Design Trace Matrix（任务 → 设计义务反溯）

| Task | Trace（D-* / 契约） | 设计依据 |
|------|--------------------|----------|
| T1 | D2, D7 | §3 D2/D7、contracts §1/§2/§4/§6 |
| T2 | D7 | contracts §1 错误码、§3 校验器 |
| T3 | D7 | contracts §1、§6 落地点 |
| T4 | D7 | contracts §6 落地点 |
| T5 | D7 | contracts §6 落地点、design §6.1 |
| T6 | D1, D2 | §3 D1/D2、§6.3 |
| T7 | D1, D4, D8 | §3、§6.3 步骤 |
| T8 | D1, D6 | §3 D6、§6.3.5 |
| T9 | D4, D9 | §3 D4/D9、§11 兜底 |
| T10 | D2, D10 | §3 D2/D10、§1.2 现状 3/4 |
| T11 | D6 | §3 D6、§1.2 现状 5 |
| T12 | D10 | §3 D10、§1.2 现状 6 |
| T13 | D1, D7 | §6.1 |
| T14 | D3, D5 | §6.2 |
| T15 | D1, D7 | §6.1 卡片"收起"按钮 |
| T16 | D4, D9, R1, R6 | §7 R1/R6 |
| T17 | D3, D5 | §6.2 状态机/派生 |
| T18 | D1, D3, D5, D9, D10 | specs 全 Scenario、§7 |

> 覆盖核对：design 的 D1–D10 全部被至少一个 task 反溯承接；contracts 的每条变更（§1/§2/§4/§6）均有任务落地；无"无 Trace"的任务。D3/D4/D5 等均已映射到实现任务。
