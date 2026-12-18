# 架构设计风险评估 · desktop-widget

> 档位：Standard ｜ design-mode：direct
> 本评估由【arch-risk-assessment】技能产出，基于 Step 1/2 设计产物（design.md，Standard 档无独立 contracts.md，接口契约并入 design §6.4；tasks.md 为辅）。
> 评估日期：2026-12-10　|　评估方：技术设计分身（sdd-development-design-workflow）
> 范围：架构级风险评估（非需求正确性、非代码级 nitpick）

---

## 1. 执行摘要

整体风险**基本可控**：无 Critical；存在 **4 项 High**，集中在"透明无边框窗口的 Windows 原生行为未验证""组件窗口创建失败可能放大为应用启动失败""高度自适应回环"以及"设计与 specs 的两处已确认偏离尚未回写验收口径"。其余为 Medium/Low，均有明确缓解路径。

- 风险计数：Critical **0** / High **4** / Medium **7** / Low **2**
- Top 风险：
  1. **R1** 透明窗口 + 自定义宽度拖拽在目标 Windows 版本未验证（High）
  2. **R2** 组件窗口创建/加载异常可能级联导致整个应用启动失败（High）
  3. **R3** 内容高度测量 ↔ `setBounds` 回环抖动（High）
  4. **R4** design 对 specs 的两处偏离（D6/D7）未同步验收口径（High）
- Go/No-Go 一句话结论：**Proceed-with-Conditions**（满足第 9 章前置条件后进入编码）

---

## 2. 评估范围与方法论

- 被评估产物：`design.md`（主，含接口契约 §6.4）、`tasks.md`（辅）；`proposal.md` + `specs/desktop-widget/spec.md`（需求可追溯基准）；`project-profile.yaml`（单仓库 fullstack、无 backend 分层配置）。
- 评估维度：D1–D12（依据 `references/assessment-methodology.md`）。
- 评分模型：概率 L(1–5) × 影响 I(1–5) → Critical(15–25) / High(9–14) / Medium(4–8) / Low(1–3)。
- 现实校验方式：**本机源码直读**（未调用 GitNexus/API Registry；本变更新增模块为主，所引用的既有符号已逐一定位行号）。已验证项：主窗口/托盘/IPC 白名单/统一信封/todo 服务与仓储/eventBus/键值表/构建入口/原型 widget.html+widget.js。`待验证` 项：Windows 透明窗口原生行为、真机多显示器 DPI、打包产物包含 widget.html（见附录）。

---

## 3. 风险矩阵热力图

```
        I=1   I=2   I=3   I=4   I=5
L=5     .     .     .     .     .
L=4     .     .     R1    .     .
L=3     R13   R9    R3,R4 R6    .
              R10   R8,R11
              R7
L=2     .     R12   R5    R2    .
L=1     .     .     .     .     .
```
（单元格为 R-ID；R1 为 High 区最高位；无 Critical 象限占用）

---

## 4. 风险登记册

### R1 · 透明无边框窗口的 Windows 原生行为与自定义拖拽未经验证
- **维度**：D3 / D11 / D12　**严重度**：L4 × I3 = **High (12)**
- **描述**：Windows 下透明窗口不支持原生 resize/阴影，关闭 DWM 时透明可能失效；design 选择 `transparent:true` + 自定义宽度手柄（design D4/D5），该组合在目标机器上的拖拽手感、圆角/透明呈现均无既有代码先例。
- **受影响组件**：`src/main/windows/widgetWindow.ts`（design §6.1.1）、`src/renderer/widget/useAutoHeight.ts` 与宽度手柄（design §6.3.4）
- **根因**：平台能力假设未落地为可验证结论；设计阶段无法替代真机验证。
- **证据**：design §10 R1、§13 待确认 1；代码库无透明窗口先例（现状仅 `mainWindow.ts` 非透明 frameless）。
- **缓解**：预防：T5.4 真机验证列为验收硬项，验证项含透明、拖拽、标题栏拖动、无任务栏、不置顶；应急：若不达预期，回退"非透明窗口 + CSS 圆角内衬（背景 alpha 固定）"方案（需回 design 评审，不在编码中临时改）。
- **残余严重度**：Medium (6)　**优先级**：P1　**状态**：Open

### R2 · 组件窗口创建/加载异常可能级联导致应用启动失败
- **维度**：D3　**严重度**：L2 × I5 = **High (10)**
- **描述**：`init()` 失败会触发 `dialog.showErrorBox` 并 `app.exit(1)`（[index.ts](file:///d:/utils/周报便签/src/main/index.ts#L55-L66)）。若 `createWidgetWindow()` 抛错（如 JSON 状态异常、`loadFile` 路径错误、`setBounds` 非法），将把"组件不可用"放大为"主窗口/提醒/周汇总全部不可用"。
- **受影响组件**：`src/main/index.ts#init`（design §6.1.5）、`widgetWindow.ts`
- **根因**：新增窗口创建未声明故障隔离边界；design 未要求对组件创建做 try/catch 降级。
- **证据**：design §6.1.5 装配顺序；index.ts 启动异常处理链路（已读）。
- **缓解**：预防：组件创建/加载包 try/catch，失败仅 `logger.error` 并继续启动，托盘"显示待办组件"可重试创建（design §8 已写"被意外销毁可重建"，需把"创建失败不阻断启动"补为硬约束）；应急：启动失败弹窗后用户可据日志定位，仍保留主窗口可用（条件满足后）。
- **残余严重度**：Low (3)　**优先级**：**P0**　**状态**：Open

### R3 · 内容高度测量与 `setBounds` 形成 resize 回环
- **维度**：D2 / D12　**严重度**：L3 × I3 = **High (9)**
- **描述**：`ResizeObserver → 测量 scrollHeight → widget:setContentHeight → setBounds → 布局变化 → 再次触发测量`，若缺少差值阈值与同值忽略，会出现持续抖动与 CPU 占用。
- **受影响组件**：`useAutoHeight.ts`、`widgetWindow.ts`（design §6.1.1/§6.3.4）
- **根因**：自适应尺寸是反馈环，design 仅在风险段给出方向性缓解，未在接口契约层强制幂等。
- **证据**：design §10 R3、D4、T3.7（含"差值 <2px 不下发"要求）。
- **缓解**：预防：`<2px` 不下发 + 主进程对同值 `setBounds` 直接返回 + 列表容器独立滚动（避免测量容器受窗口高度反向影响）；应急：提供高度上限（`workArea-24`）与 120 下限钳制，极端情况退化为固定高度 + 内部滚动。
- **残余严重度**：Medium (4)　**优先级**：P1　**状态**：Open

### R4 · design 对 specs 的两处偏离未同步验收口径
- **维度**：D1 / D12　**严重度**：L3 × I3 = **High (9)**
- **描述**：D6 将"顶部常驻输入框"改为"「＋」生成空白行"；D7 改为"隐藏仅本次运行有效"。二者已由用户确认并记入 design §12，但 `specs/desktop-widget/spec.md` 的 Requirement/Scenario 与 `proposal.md` 验收标准 2 仍保留原文，后续 verify 阶段按 specs 核对会判为"实现偏离"。
- **受影响组件**：design D6/D7、specs "组件内新增当天待办"与"组件常驻桌面与窗口形态"、proposal 验收标准 1/2
- **根因**：上游 delta spec 未随交互调整同步；设计阶段无权修改 specs，只做了显式偏离记录。
- **证据**：design §12 #11/#12；specs 原文（已读）；tasks T3.5 断言。
- **缓解**：预防：编码前由需求侧对 specs/proposal 做一次同步修订（或在 verify 阶段以 design D6/D7 + 用户确认记录作为判定依据）；应急：verify 时以"已确认偏离清单"逐条豁免并留痕。
- **残余严重度**：Medium (4)　**优先级**：P1　**状态**：Open

### R5 · 多显示器与 DPI 缩放下的坐标恢复偏差
- **维度**：D4 / D12　**严重度**：L2 × I3 = **Medium (6)**
- **描述**：`getBounds/workArea` 虽同为 DIP，但跨不同缩放比例的显示器迁移时，保存的坐标可能在目标屏越界或偏移。
- **受影响组件**：`WidgetStateService.resolveVisibleBounds/getMaxHeight`（design §6.1.2）
- **根因**：仅按显示器 workArea 求交，未考虑缩放变化后的逻辑坐标重映射。
- **证据**：design §10 R4；`resolveVisibleBounds` 设计为纯函数（T5.1 可测）。
- **缓解**：预防：恢复时以 `screen.getDisplayMatching` + 主屏 `workArea` 钳制保证"至少完整可见"；应急：越界时回落默认右下角。
- **残余严重度**：Low (3)　**优先级**：P2　**状态**：Open

### R6 · 独立渲染入口导致构建/打包遗漏白屏
- **维度**：D7 / D12　**严重度**：L2 × I4 = **Medium (8)**
- **描述**：新增 `widget.html` 多入口后，若 `electron.vite.config.ts` 未加 input 或打包未包含产物，`loadFile` 失败 → 组件白屏/空白窗。
- **受影响组件**：`electron.vite.config.ts`、`package.json` 构建脚本、`widgetWindow.ts` 加载路径
- **根因**：单入口假设被打破，构建面扩大。
- **证据**：design §6.3.1、T3.1、T4.1、R7。
- **缓解**：预防：T4.1 强制核对 dev/build 两态产物与 `loadFile` 路径（含打包后 asar 内路径）；应急：加载失败时隐藏窗口并记日志，不阻断主流程（与 R2 同一降级策略）。
- **残余严重度**：Low (3)　**优先级**：P1　**状态**：Open

### R7 · design "仅组件窗口可调用"的发送方校验未进入任务验收
- **维度**：D5 / D7　**严重度**：L3 × I2 = **Medium (6)**
- **描述**：design §6.4 注明"仅组件窗口可调用（`BrowserWindow.fromWebContents(event.sender)` 校验）"，但 `tasks.md` T2.3 的实现要求/验收标准未包含该约束，存在实现漏项 → 主窗口也可调用 `widget:setVisible` 等通道（本地可信窗口，实际危害有限，但属设计与任务不一致）。
- **受影响组件**：`src/main/ipc/channels/widget.ts`、tasks T2.3
- **根因**：契约说明与任务分解未对齐（MEDIUM 级语义漂移）。
- **证据**：design §6.4 表头注释；tasks T2.3（已读）。
- **缓解**：预防：编码前在 tasks T2.3 补充"校验发送窗口为组件窗口，否则 `ERR_INTERNAL_001`"并纳入验收；应急：若判定本地单机无越权场景，可在 design 中显式降级该约束并留痕（二选一，不允许静默）。
- **残余严重度**：Low (2)　**优先级**：P1　**状态**：Open

### R8 · "历史未完成"全量展示缺乏数量上限
- **维度**：D2 / D9　**严重度**：L2 × I3 = **Medium (6)**
- **描述**：specs 要求展示全部早于今天的未完成待办（无时间窗），`todo:list {filter:'open'}` 全量返回并在组件内全部渲染，长期使用后条目可能达数百，组件常驻会增加常驻内存/首屏耗时。
- **受影响组件**：`useWidgetTodos.ts`、列表渲染（design §6.3.2/§6.3.4）
- **根因**：需求口径为全量，设计未设渲染上限或虚拟滚动。
- **证据**：specs "历史未完成按日期从早到晚"；design §1.3 C-7（内部滚动）。
- **缓解**：预防：内部滚动已实现；实现后以 200/500/1000 条数据做一次渲染耗时测量（T5.4 扩展项）；应急：必要时按日期分组懒渲染（不改变数据口径）。
- **残余严重度**：Medium (4)　**优先级**：P2　**状态**：Open

### R9 · 组件窗口显隐/状态异常缺少可观测手段
- **维度**：D8　**严重度**：L3 × I2 = **Medium (6)**
- **描述**：组件不可见类问题（创建失败、位置在屏外、被隐藏）排查依赖用户描述；design 仅在状态服务处记 warn，未规划统一的显隐/位置日志。
- **受影响组件**：`widgetWindow.ts`、`WidgetStateService`、`tray.ts`
- **根因**：可观测性设计薄弱（项目既有 logger 可用但未纳入设计约束）。
- **证据**：design §8 仅"记日志"泛述；`logger` 已存在可复用。
- **缓解**：预防：创建、显隐切换、位置恢复回退、状态读写失败统一 `logger.info/warn`（带 bounds/可见态）；应急：托盘勾选态即人工可见的当前状态入口。
- **残余严重度**：Low (3)　**优先级**：P2　**状态**：Open

### R10 · 透明 + `backdrop-filter` 的 GPU 开销
- **维度**：D2 / D9　**严重度**：L3 × I2 = **Medium (6)**
- **描述**：常驻窗口持续使用透明与 `blur(20px)`，低配/远程桌面环境可能出现卡顿或闪烁。
- **受影响组件**：`widget.css`（design §6.3.4）
- **根因**：视觉方案依赖合成层能力，未定义降级阈值。
- **证据**：design §10 R2；原型样式。
- **缓解**：预防：模糊半径固定 20px、避免大面积动画；应急：不透明度 100% 时可退化为纯白卡（视觉降级在 design 中已允许）。
- **残余严重度**：Low (3)　**优先级**：P2　**状态**：Open

### R11 · 用户隐藏组件后的可见性恢复入口单一
- **维度**：D1 / D8　**严重度**：L3 × I2 = **Medium (6)**
- **描述**：显隐仅托盘与组件右键两处；组件隐藏后唯一恢复入口是托盘复选项，若托盘图标被系统折叠，用户可能认为功能丢失。
- **受影响组件**：`tray.ts`、design §6.1.4
- **根因**：显隐入口设计遵循"组件内不放展开按钮"，恢复路径少。
- **证据**：specs "组件显隐控制"；design D7/D9；design §13 待确认 4。
- **缓解**：预防：托盘复选项始终展示勾选态；D7 保证重启后自动显示；应急：如需可在主窗口/设置页追加"显示组件"入口（非本期范围，产品确认后增量）。
- **残余严重度**：Low (3)　**优先级**：P3　**状态**：Open

### R12 · 依赖与技术版本风险
- **维度**：D11　**严重度**：L1 × I2 = **Low (2)**
- **描述**：不新增依赖，仅使用既有 Electron ^45.6.2 / Vue ^3.5.47 / better-sqlite3 ^13.2.0；风险为 Electron 透明窗口行为的版本差异。
- **受影响组件**：`package.json`
- **根因**：平台特性随 Electron 版本演进。
- **证据**：package.json `//versionEvidence`（npm view 2026-12-09 取证）。
- **缓解**：预防：不升级主版本；应急：透明行为异常时按 R1 回退方案处理。
- **残余严重度**：Low (2)　**优先级**：P3　**状态**：Open

### R13 · design 待确认项对交付的潜在影响
- **维度**：D12　**严重度**：L2 × I2 = **Low (4 → Low)**
- **描述**：design §13 共 4 项待确认：真机透明表现、原型残留 composer 样式、Toast 宿主可复用性、隐藏恢复辅助入口。前三项不改变契约，第四项为非本期范围。
- **受影响组件**：design §13、tasks T3.3/T5.4
- **根因**：设计阶段无法覆盖真机验证与组件复用细查。
- **证据**：design §13（已读）；`toast.ts` 与 `ToastHost.vue` 均存在（已读，可复用性待实现时确认）。
- **缓解**：预防：T5.4 真机验证 + T3.3 实现时读 `ToastHost.vue` 决定复用/自建；应急：自建轻量 Toast，不阻塞。
- **残余严重度**：Low (2)　**优先级**：P3　**状态**：Open

---

## 5. 风险热点

| 组件/模块 | 关联风险 | 最高严重度 | 建议 |
|---|---|---|---|
| `widgetWindow.ts`（窗口创建/生命周期/尺寸应用） | R1、R2、R5、R9 | High | 重点实现 + 故障隔离 + 真机验证；编码前落实 R2 降级 |
| 渲染层测量与拖拽（`useAutoHeight.ts` + 宽度手柄） | R1、R3、R10 | High | 重点测试阈值/防抖；低配机性能抽查 |
| 契约与任务一致性（§6.4 与 T2.3） | R4、R7 | High | 编码前对齐 sender 校验与偏离清单 |
| 构建入口与打包 | R6 | Medium | T4.1 双态产物核对 |
| 组件数据渲染 | R8、R11 | Medium | 大数据量渲染测量 + 恢复入口 |

---

## 6. 级联失效分析

```mermaid
flowchart LR
    A[createWidgetWindow 抛错<br/>坏状态/加载失败] --> B[init 抛出异常]
    B --> C[showErrorBox + app.exit 1]
    C --> D[主窗口不可用]
    C --> E[工作日提醒调度不启动]
    C --> F[周汇总能力不可用]
    D --> G[用户无法记录/查看待办]
```

> 关键链：**R2** 是唯一会把"组件局部故障"放大为"应用整体不可用"的级联链，且当前 design 未显式隔离，故列为 P0 前置条件。

```mermaid
flowchart LR
    H[透明窗口在目标机不达预期] --> I[拖拽/圆角/透明失效]
    I --> J[按 R1 回退方案重新设计]
    J --> K[编码返工]
```

> R1 属"验证失败即返工"链，影响交付节奏但不影响数据安全，列为 P1 并在编码后立即真机验证。

---

## 7. 缓解路线图

| 优先级 | 时机 | 风险 | 缓解动作 | 负责 |
|---|---|---|---|---|
| P0 | **编码前** | R2 | 在 `index.ts` 装配处将组件创建/加载包 try/catch，失败仅记日志并继续启动；托盘显隐可重试创建 | 待分配 |
| P1 | 编码前 | R7 | tasks T2.3 补齐"发送方窗口校验"，或 design 显式降级并留痕（二选一） | 待分配 |
| P1 | 编码前 | R4 | 与需求侧同步 specs/proposal 的 D6/D7 口径，或在 verify 阶段以已确认偏离清单豁免 | 待分配（需求侧） |
| P1 | 编码中 | R1、R3、R6 | 真机验证计划（T5.4）、高度阈值实现（T3.7）、构建双态核对（T4.1） | 待分配 |
| P2 | 编码中 | R5、R8、R9、R10 | 多屏回退单测、大数据量渲染测量、显隐日志、模糊降级 | 待分配 |
| P3 | 上线前 | R11、R12、R13 | 恢复入口评估、版本行为回归、待确认项闭环 | 待分配 |

---

## 8. 待确认项与交付风险

| design 待确认 | 交付风险 | 阻塞编码 | 建议 |
|---|---|---|---|
| §13-1 透明窗口真机表现 | 验证失败需回退方案（R1） | 否 | 编码完成后立即真机验证；不达标回 design 评审 |
| §13-2 原型残留 `.widget-composer` 样式 | 无（仅原型整洁度） | 否 | 原型维护者清理 |
| §13-3 Toast 宿主可复用性 | 低（可自建） | 否 | 实现时读 `ToastHost.vue` 决定，默认复用 `toast.ts` + 轻量宿主 |
| §13-4 隐藏恢复辅助入口 | 低（R11） | 否 | 产品确认，本期不做 |

汇总：待确认 **4** 项，阻塞编码 **0** 项。

---

## 9. Go/No-Go 闸口建议

- **结论**：**Proceed-with-Conditions**
- **判定依据**：Critical 0 / High 4 / 热点 3 个 / 高危级联链 1 条（R2）
- **前置条件清单（编码前必须满足）**：
  1. **R2**：组件窗口创建/加载失败不得阻断应用启动——装配处 try/catch + 日志 + 托盘可重试创建，并纳入 tasks 漏洞修复/实现约束。
  2. **R7**：统一 `widget:*` 通道的发送方校验口径——tasks T2.3 补充 `BrowserWindow.fromWebContents(event.sender)` 校验（不匹配返回 `ERR_INTERNAL_001`），或 design 显式降级并留痕。
  3. **R4**：D6/D7 偏离口径与需求侧对齐——同步 specs/proposal 或在 verify 阶段以已确认偏离清单豁免，避免按 specs 原文误判实现不合规。
- **P1（编码中/验收前，非阻塞）**：R1 真机验证、R3 阈值与幂等实现、R6 构建双态核对。
- **建议下一步**：满足 3 条前置条件后进入编码（`ai-apply-change`）；R1 验证不通过时回退 design 评审，不在编码中临时改造窗口形态。

---

## 10. 附录：评估证据日志

- 现实校验方式：本机源码直读（未调用 GitNexus / API Registry）。
- 已核对关键证据：
  - 启动异常链：[src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts#L55-L66)、`init()` 装配（同文件 L85-L190）
  - 主窗口生命周期与 frameless 配置：[mainWindow.ts](file:///d:/utils/周报便签/src/main/windows/mainWindow.ts#L10-L57)
  - IPC 白名单/信封/校验风格：[types.ts](file:///d:/utils/周报便签/src/shared/types.ts#L105-L172)、[handle.ts](file:///d:/utils/周报便签/src/main/ipc/handle.ts)、[error.ts](file:///d:/utils/周报便签/src/main/ipc/error.ts)、[validate.ts](file:///d:/utils/周报便签/src/main/ipc/validate.ts)
  - 数据层与广播：[todoService.ts](file:///d:/utils/周报便签/src/main/services/todoService.ts)、[todoRepository.ts](file:///d:/utils/周报便签/src/main/repositories/todoRepository.ts)、[eventBus.ts](file:///d:/utils/周报便签/src/main/system/eventBus.ts)
  - 键值持久化：[settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts)、[schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts)
  - 托盘与自启：[tray.ts](file:///d:/utils/周报便签/src/main/system/tray.ts)、[loginItem.ts](file:///d:/utils/周报便签/src/main/system/loginItem.ts)
  - 渲染层数据与 Toast：[useTodos.ts](file:///d:/utils/周报便签/src/renderer/stores/useTodos.ts)、[api/desktop.ts](file:///d:/utils/周报便签/src/renderer/api/desktop.ts)、[api/toast.ts](file:///d:/utils/周报便签/src/renderer/api/toast.ts)
  - 构建入口：[electron.vite.config.ts](file:///d:/utils/周报便签/electron.vite.config.ts)
  - 原型：[widget.html](file:///d:/utils/周报便签/openspec/sdlc-agent/原型设计分身/周报便签/widget.html)、[widget.js](file:///d:/utils/周报便签/openspec/sdlc-agent/原型设计分身/周报便签/assets/widget.js)
- `待验证` 清单：
  1. Windows 10/11 透明窗口 + 自定义宽度拖拽的真实行为（R1）
  2. 跨不同 DPI 缩放显示器迁移后的坐标恢复（R5）
  3. 打包产物（asar）包含 `out/renderer/widget.html`（R6）
  4. `ToastHost.vue` 在组件入口内独立挂载的可行性（§13-3）
- 自检锚点：A1–A12 全部满足（需求 11 条全覆盖、每条风险有证据、12 维度均评估或 N/A、结论明确、无 Critical 全 Low 的走过场、也无处处 Critical）。
- 12 维度覆盖说明：D1–D12 全部评估（D10 合规：单机零网络、无 PII 采集、无跨境数据，N/A；已并入 R12/R13 说明）。
