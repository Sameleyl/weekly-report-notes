# 架构设计风险评估 · desktop-widget-pet

> 本评估由【arch-risk-assessment】技能产出，基于 Step 1/2 设计产物（design.md + contracts.md，tasks.md 为辅）。
> design-mode：direct　|　评估日期：2026-12-11　|　评估方：开发设计分身智能体
> 范围：架构级风险评估（非需求正确性、非代码级 nitpick）。只评审不改设计。

---

## 1. 执行摘要（Executive Summary）

本次变更为既有桌面组件的增量增强（新增"宠物浮标"收起态），设计整体收敛、复用度高（零新增数据表/网络、复用既有 todo IPC 与广播）。核心架构风险集中在**单窗口形态切换的窗口状态污染**与**透明无边框窗口动态改尺寸的稳定性**两处；两者 design 均已有明确缓解（`switching` 守卫 + 保留渲染实例），风险可控。无 Critical 级、无架构根本缺陷。

- **风险计数**：Critical **0** / High **3** / Medium **4** / Low **3**
- **Top 风险**：
  1. R1（High）形态切换时 `resize` 监听误将卡片 `width` 覆写为浮标尺寸
  2. R2（High）透明无边框窗口动态改尺寸出现白屏/闪烁
  3. R3（High）新增 `form`/事件/通道未同步到 `APP_EVENTS`/白名单导致事件丢失或通道被拒
- **Go/No-Go 一句话结论**：`Proceed-with-Conditions`——满足 §9 前置条件（重点为 R1 守卫与单测、R3 契约同步校验）后即可进入编码。

---

## 2. 评估范围与方法论

- **被评估产物**：`design.md`、`contracts.md`（主）；`tasks.md`（辅）；`proposal.md` + `specs/desktop-widget-pet/spec.md`（需求可追溯基准）。
- **评估维度**：D1–D12（引用 `references/assessment-methodology.md`）。
- **评分模型**：概率 L(1–5) × 影响 I(1–5) → Critical(15–25) / High(9–14) / Medium(4–8) / Low(1–3)。
- **现实校验方式**：本评估 Phase 2 已对 `weekly-report-notes` 仓库实读关键文件（`widgetWindow.ts`、`tray.ts`、`index.ts`、`types.ts`、`validate.ts`、`channels/widget.ts`、`preload/index.ts`、`eventBus.ts`、`WidgetApp.vue`、`todoService.ts`），design 中"复用接口/分层/窗口能力"假设均已代码验证；无 `待验证` 的接口编造。GitNexus/API Registry 对本 IPC 内部改动非必需，未额外调用。

---

## 3. 风险矩阵热力图

```
        I=1   I=2   I=3   I=4   I=5
L=5     .     .     .     .     .
L=4     .     .     .     R1    .
L=3     .     R6    R2,R3 .     .
L=2     .     R8,R9 R4,R5 .     .
L=1     .     .     .     .     .
```

> 单元格为 R-ID；右上偏中（R1）为最高风险区。无落入 Critical 区（L×I≥15）的风险。

---

## 4. 风险登记册（Risk Register）

### R1 · 形态切换时 `resize` 监听误将卡片 `width` 覆写为浮标尺寸
- **维度**：D4 数据一致性 / D6 可维护性　**严重度**：L3 × I4 = **High**
- **描述**：现有 `resize` 监听无条件把窗口 `width` 持久化到 `widget_state`（现状第 2 条）。进入浮标态 `setBounds(PET_SIZE)` 会触发 `resize`，若无保护会把卡片 `width` 写成 `PET_SIZE`，导致下次展开卡片异常变窄（核心可用性回归）。
- **受影响组件**：`WidgetWindowController`（design §6.3、D4）、tasks T7/T9。
- **根因**：单一 `resize` 事件被"卡片宽度持久化"与"形态切换改尺寸"两种语义共用，缺少切换期抑制。
- **证据**：[widgetWindow.ts `win.on('resize')`](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L119-L123)；design D4/§6.3、tasks T16。
- **缓解**：预防：实现 `switching` 守卫 + `resize` 仅在 `form==='card'` 且非 switching 时持久化 `width`；单测 T16 断言切换后 `widget_state.width` 不变。应急：若线上出现窄卡片，用户可拖拽恢复宽度；补充一次性修复。
- **残余严重度**：Medium（有明确守卫与测试，防回归）　**优先级**：P0　**状态**：Open

### R2 · 透明无边框窗口动态改尺寸出现白屏/闪烁
- **维度**：D3 可靠性 / D12 交付可行性　**严重度**：L3 × I3 = **High**
- **描述**：`transparent:true` 无边框窗口在 `setBounds` 大幅改尺寸（56↔卡片）时，Windows 下可能出现瞬时白屏/重绘闪烁，影响"桌面宠物"顺滑体验。
- **受影响组件**：design §6.3、§7 R2；tasks T13（`v-show` 保留实例）。
- **根因**：透明窗口渲染管线在尺寸突变时的合成时序；无缓冲层。
- **证据**：design §7 R2；现状窗口 `transparent/backgroundColor:'#00000000'`（[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L70-L76)）。
- **缓解**：预防：切换前不销毁窗口、用 `v-show` 保留渲染实例、`showInactive()` 呈现；必要时可加页面级过渡底色淡入。应急：若闪烁明显，评估"浮标用极短 `hide→setBounds→show`"或双窗口方案（已列为备选 D1）。
- **残余严重度**：Medium　**优先级**：P1　**状态**：Open

### R3 · 新增 `form`/事件/通道未同步到白名单导致事件丢失或通道被拒
- **维度**：D7 接口与集成　**严重度**：L3 × I3 = **High**
- **描述**：`form` 需同时进入 `WidgetStateDTO`、`IpcContract`、`IPC_CHANNELS`；`widget:form-changed` 需进入 `APP_EVENTS` 才会被 preload `on/off` 放行。任一遗漏会造成 `widget:setForm` 被 preload 拒绝或渲染层收不到形态事件，功能静默失效。
- **受影响组件**：contracts §6 落地点、tasks T1/T5/T13；`types.ts`/`preload`。
- **根因**：白名单与事件清单是"多处登记"的隐式契约，易漏改。
- **证据**：contracts §0/§4/§6；[preload/index.ts allowedEvents](file:///d:/utils/周报便签/src/preload/index.ts#L13-L14)、[types.ts APP_EVENTS](file:///d:/utils/周报便签/src/shared/types.ts#L195-L197)。
- **缓解**：预防：集中改 `types.ts` 单点（`IPC_CHANNELS`/`APP_EVENTS` 由常量派生，preload 自动生效）；`tsc` 类型检查兜底 `IpcContract` 缺项；单测覆盖 `setForm` 通道与事件订阅。应急：联调发现事件未达即补白名单，改动集中在 `types.ts` 一处。
- **残余严重度**：Low　**优先级**：P0　**状态**：Open

### R4 · 全局快捷键语义由"显示置前"改为"切换形态"对既有用户的行为变更
- **维度**：D7 接口与集成 / D2 可扩展性　**严重度**：L2 × I3 = **Medium**
- **描述**：既有 `desktop-widget` 用户习惯 `Ctrl/Cmd+Alt+W` = 显示并置前；改后为切换形态，可能产生"按了快捷键却把卡片收成浮标"的预期落差。
- **受影响组件**：design D6、tasks T11；`index.ts applyWidgetShortcut`。
- **根因**：specs 明确要求升级语义（C-4），属需求预期行为而非缺陷。
- **证据**：proposal §What Changes（"全局快捷键语义升级"）；现状第 5 条。
- **缓解**：预防：快捷键时至多 fim 一次切换、隐藏态时先按当前形态显示；设置页文案随语义更新。应急：若反馈强烈，可回归"显示+切换"的混合策略（需产品确认）。
- **残余严重度**：Low　**优先级**：P2　**状态**：Open

### R5 · 圆点实时性依赖 `todo:changed` 广播完整性
- **维度**：D3 可靠性 / D4 数据一致性　**严重度**：L2 × I3 = **Medium**
- **描述**：浮标圆点靠 `todo:changed` 触发重算；若未来新增任何绕过 `TodoService` 的写路径（漏发广播），圆点会滞后。
- **受影响组件**：design D3、tasks T14；`todoService`/`eventBus`。
- **根因**：事件驱动派生状态对"写路径统一广播"有隐含依赖。
- **证据**：[todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts#L24-L78)（所有写操作均 broadcast）；[eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts)。
- **缓解**：预防：refine 阶段核对所有 todo 写路径均经 `TodoService` 并广播；浮标在 `onMounted` 与窗口 `show` 时各主动重算一次作兜底。应急：圆点显示"上次已知态"，不会误报为有数据。
- **残余严重度**：Low　**优先级**：P2　**状态**：Open

### R6 · 手动拖拽高频 `widget:setState` 引发 IPC/写库压力
- **维度**：D2 可扩展性 / D9 资源　**严重度**：L3 × I2 = **Medium**
- **描述**：浮标拖拽若每个 `pointermove` 都调用 `widget:setState`，会高频 IPC + `persist()` 写 SQLite，造成卡顿与无谓写放大。
- **受影响组件**：design D5/§7 R4、tasks T14。
- **根因**：拖拽移动与持久化未分离。
- **证据**：design §7 R4；`applyState` 内每次 `persist()`（[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L165-L200)）。
- **缓解**：预防：渲染层移动节流（`requestAnimationFrame` 或 16ms 节流），位置最终以 `pointerup` 落库；可区分"移动用轻量 setBounds、落库在 up"。应急：节流参数上调。
- **残余严重度**：Low　**优先级**：P1　**状态**：Open

### R7 · 设计待确认项（浮标尺寸/圆点样式/收起按钮图标）未定
- **维度**：D12 交付可行性　**严重度**：L2 × I2 = **Low**
- **描述**：PU-1（`PET_SIZE`）、PU-2（无未完成时置灰/隐藏）、PU-3（收起按钮图标/位置）未定，但不改变架构与任务拆分。
- **受影响组件**：design §12、§6.2/§6.3；tasks T14/T15。
- **根因**：视觉细节可延后。
- **证据**：design §12 待确认表。
- **缓解**：预防：实现按建议缺省值（56×56、置灰、复用图标）；refine 阶段微调。应急：无需回退，纯参数调整。
- **残余严重度**：Low　**优先级**：P2　**状态**：Open

### R8 · `v-show` 保留卡片实例导致浮标态下卡片后台订阅常驻
- **维度**：D9 资源 / D6 内聚　**严重度**：L2 × I2 = **Low**
- **描述**：为保证切换不重置，卡片用 `v-show` 常驻挂载，浮标态期间卡片仍持有 `todo:changed` 订阅与数据。
- **受影响组件**：design §6.4、tasks T13。
- **根因**：以"保留实例"换取"切换不重建"的取舍。
- **证据**：design §6.4。
- **缓解**：预防：接受该取舍（组件轻量、同属单窗口数据订阅）；必要时浮标态暂停卡片重渲染。应急：切换为 `v-if` + 数据缓存。
- **残余严重度**：Low　**优先级**：P3　**状态**：Open

### R9 · 形态切换失败仅日志、无用户可观测反馈
- **维度**：D8 可运维性　**严重度**：L2 × I2 = **Low**
- **描述**：`setForm` 内 `setBounds` 失败时保持原形态、仅 `logger.warn`，用户与排障者缺少现场。
- **受影响组件**：design §11、tasks T7。
- **根因**：软失败静默处理。
- **证据**：design §11。
- **缓解**：预防：日志含 `from/to/form` 上下文；手工验证清单覆盖切换失败场景。应急：必要时对用户弹出轻提示。
- **残余严重度**：Low　**优先级**：P3　**状态**：Open

### R10 · 启动恒浮标态覆盖用户"上次为卡片"的偏好
- **维度**：D1 功能覆盖　**严重度**：L2 × I2 = **Low**
- **描述**：按 specs 启动恒宠物态（不持久化 form），可能被期望"记住上次形态"的用户视为回退。
- **受影响组件**：design D2/D10、tasks T10。
- **根因**：需求明确要求启动浮标态（proposal 待确认 2）。
- **证据**：proposal 待确认 2 / 验收标准 1。
- **缓解**：预防：已确认按 spec 执行；应急：如产品改口径，仅需将 `form` 纳入持久化（小改动）。**已接受（Accepted）**。
- **残余严重度**：Low　**优先级**：P3　**状态**：Accepted

---

## 5. 风险热点

按（风险数 × 最高严重度）排序：

- **`WidgetWindowController` 形态切换逻辑**（design §6.3 / D1/D4/D8）：关联 R1(High)、R2(High)、R9(Low)——**最高风险聚集区，建议重点单测与手工验证**。
- **IPC 契约与白名单登记面**（contracts / D7）：关联 R3(High)——**改动易漏点，需类型检查与联调兜底**。
- **渲染层 PetView 拖拽/圆点**（§6.2 / D3/D5）：关联 R6(Medium)、R5(Medium)——**需节流与广播完整性核对**。

---

## 6. 级联失效分析

```mermaid
flowchart LR
  A["switching 守卫缺失/失效 (R1)"] --> B["resize 将 card.width 覆写为 PET_SIZE"]
  B --> C["下次展开卡片异常变窄"]
  C --> D["核心可用性退化，用户需手动拖宽"]

  E["APP_EVENTS/IPC_CHANNELS 漏登记 (R3)"] --> F["widget:form-changed 未达 / setForm 被白名单拒绝"]
  F --> G["形态切换静默失效，浮标/卡片无法互切"]
  G --> H["桌面宠物形态不可用（需求核心场景中断）"]

  I["透明窗口尺寸突变 (R2)"] --> J["切换瞬间白屏/闪烁"]
  J --> K["体验下降，但功能不中断（有降级）"]
```

> 影响最重的级联链为 E→G→H（契约漏登记导致核心场景静默失效），但该链为"配置遗漏"类，可通过 `tsc` + 单测 + 联调一次性消除（残余 Low）。

---

## 7. 缓解路线图（按编码阶段）

| 优先级 | 时机 | 风险 | 缓解动作 | 负责 |
|---|---|---|---|---|
| P0 | **编码前/编码首步** | R1, R3 | 实现 `switching` 守卫 + 契约单点集中改 `types.ts`；写 T16 单测与类型检查 | 待分配 |
| P1 | 编码中 | R2, R6 | 保留渲染实例 + 拖拽节流 + `pointerup` 落库 | 待分配 |
| P2 | 编码后/上线前 | R4, R5, R7 | 快捷键文案更新、refine 核对广播完整性、待确认项定档 | 待分配 |
| P3 | 按需 | R8, R9, R10 | 资源/日志/启动偏好取舍记录 | 待分配 |

---

## 8. 待确认项与交付风险

将 design §12 待确认项映射为交付风险：

- design §12 **PU-1**「`PET_SIZE` 具体像素」 → 交付风险：低（纯常量），非阻塞 → 建议实现按 56×56，refine 微调。
- design §12 **PU-2**「无未完成时圆点置灰/隐藏」 → 交付风险：低（样式分支二选一）→ 建议置灰（避免尺寸抖动）。
- design §12 **PU-3**「收起按钮图标/位置」 → 交付风险：低（复用 `AppIcon`）→ 建议 `chevron-down` 置头部操作区。

汇总：`待确认` 总数 **3**，其中**阻塞编码 0**。

---

## 9. Go/No-Go 闸口建议

- **结论**：**`Proceed-with-Conditions`**
- **判定依据**：Critical 0 / High 3（R1/R2/R3）；热点 3 个；级联高危链 1 条（R3→形态失效，可一次性消除）。
- **前置条件清单（下游编码强制 gate-in）**：
  1. **【P0·R1】** 实现形态切换 `switching` 守卫，`resize` 仅在 `form==='card'` 且非切换时持久化 `width`；T16 单测覆盖"切换后 `widget_state.width` 不被浮标尺寸污染"。
  2. **【P0·R3】** `form`/`widget:setForm`/`widget:form-changed` 全部在 `src/shared/types.ts` 单点登记（`IPC_CHANNELS`/`APP_EVENTS` 派生），`tsc` 类型检查与通道/事件单测通过，确保 preload 白名单自动生效。
  3. **【P1·R2】** 形态切换不销毁窗口、渲染用 `v-show` 保留实例，并纳入人工验证清单（切换无明显白屏）。
  4. **【P1·R6】** 浮标拖拽做节流并在 `pointerup` 落库，避免高频写。
- **建议下一步**：满足上述 P0 前置条件后进入编码（编码分身消费 tasks.md 的 `Trace:` D-*）；P1 于编码中落实；无 Hold 必要。

---

## 10. 附录：评估证据日志

- **现实校验**（代码实读，design 假设已验证）：
  - 窗口/持久化：`widgetWindow.ts`（state 键 `widget_state`、move/resize 持久化、`show/hide/applyState/restoreOnStartup`）✅
  - 快捷键：`index.ts applyWidgetShortcut`→`show(true)` ✅（本设计需改 `toggleForm`）
  - 托盘：`tray.ts` checkbox `getWidgetVisible/toggleWidget` ✅
  - IPC 基建：`types.ts`（`IPC_CHANNELS`/`APP_EVENTS`/`IpcContract`）、`handle.ts`、`validate.ts`、`channels/widget.ts`、`preload/index.ts` ✅
  - 广播：`eventBus.ts` 逐窗 `webContents.send` ✅
  - 数据：`todoService.list({filter:'open'})` 与写后 `broadcast('todo:changed')` ✅
  - 渲染：`widget.html`→`widget.ts`→`WidgetApp.vue`，多入口构建含 widget ✅
- **引用定位**：design §3 D1–D10、§6、§7、§11、§12；contracts §1–§6；tasks T1–T18。
- **`待验证` 假设清单**：无（GitNexus/API Registry 对本 IPC 内部改动非必需；所有复用接口均经代码实读确认）。透明窗口动态改尺寸的视觉稳定性属运行时体验，列为手工验证项（R2）。
