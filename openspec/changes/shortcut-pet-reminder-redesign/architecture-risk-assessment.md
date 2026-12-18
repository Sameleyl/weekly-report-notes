# 架构设计风险评估 · shortcut-pet-reminder-redesign

> 本评估由【arch-risk-assessment】技能产出，基于 Step 1/2 设计产物（design.md + contracts.md，tasks.md 为辅）。
> design-mode：direct　|　评估日期：2026-12-18　|　评估方：开发设计分身智能体
> 范围：架构级风险评估（非需求正确性、非代码级 nitpick）。只评审不改设计。
> 被评估产物：`openspec/changes/shortcut-pet-reminder-redesign/design.md`、`contracts.md`（主）；`tasks.md`（辅）；`proposal.md` + `specs/**`（需求基准）；`project-profile.yaml`（单机 fullstack 仓库）。

---

## 1. 执行摘要（Executive Summary）

本次变更是对既有 Electron 单机桌面应用的**增量改造**（4 个能力：快捷键唤出置顶、宠物恒置顶与重设计、待办提醒规则灵活配置、品牌多尺寸图标）。设计整体收敛：复用既有窗口控制器、IPC 白名单/信封/校验、SQLite 单表与调度纯函数；跨模块改动集中在 `WidgetWindowController`、`WidgetShortcutManager`、`reminder_setting` schema v2 迁移与调度判定、图标资源交付四处，均给出确定性实现步骤、契约字段与单测/人工验证义务。

核心风险集中在**“修复旧缺陷的正确性闭环”**（快捷键失败保留旧键、宠物置顶不抢焦点）、**数据迁移与幂等键兼容**、以及**新图标多尺寸 ICO 的构建期交付可行性**；均无架构根本缺陷，且设计已有明确缓解与验证任务。无 Critical 级风险。

- **风险计数**：Critical **0** / High **5** / Medium **7** / Low **2**
- **Top 风险**：
  1. **R1（High）** 快捷键注册实现若未严格“先注册新键、失败保留旧键”，旧快捷键会在保存冲突时失效
  2. **R2（High）** 宠物“恒置顶”与“不抢焦点”在多显示路径上互相破坏（`show(true)`/显隐恢复仍可能 focus 或降级置顶）
  3. **R3（High）** schema v2 迁移与旧 `weekday_scope`/幂等键兼容不足，导致升级后重复或漏提醒
  4. **R4（High）** 幂等键格式变更若破坏 `deleteFiredBefore` 的 `substr(key,7,10)` 日期段位，将导致过期键无法清理
  5. **R5（High）** 图标多尺寸 ICO 依赖构建期 Electron 离屏渲染与手工封装，存在环境失败或小尺寸不可辨识风险
- **Go/No-Go 一句话结论**：**`Proceed-with-Conditions`**——满足 §9 的 P0 前置条件（重点 R1/R2/R3/R4/R9 单测与 R5 图标产出验收）后即可进入编码。

---

## 2. 评估范围与方法论

- **被评估产物**：`design.md`（§1–§6.16）、`contracts.md`（§0–§9）为主；`tasks.md`（T1–T33）为辅；`proposal.md` + 4 个 `specs/*/spec.md` 为需求可追溯基准；`project-profile.yaml` 确认单仓库 `weekly-report-notes`（fullstack，无 PSV/HTTP/跨中心）。
- **评估维度**：D1–D12（引用 `references/assessment-methodology.md`）。
- **评分模型**：概率 L(1–5) × 影响 I(1–5) → Critical(15–25) / High(9–14) / Medium(4–8) / Low(1–3)。
- **现实校验方式**：2026-12-18 对 `weekly-report-notes` 仓库实读关键源码与配置（`widgetWindow.ts`、`index.ts`、`settings.ts`、`validate.ts`、`register.ts`、`schedulerLogic.ts`、`schedulerService.ts`、`holidayService.ts`、`settingRepository.ts`、`schema.ts`、`migrate.ts`、`seed.ts`、`SettingsPage.vue`、`useSettings.ts`、`desktop.ts`、`PetView.vue`、`petView.ts`、`WidgetRoot.vue`、`WidgetApp.vue`、`tray.ts`、`mainWindow.ts`、`resources.ts`、`electron-builder.yml`、`package.json`、`tests/unit/*.spec.ts`），并参考既有诊断报告 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md`。本会话未提供 GitNexus/API Registry MCP 工具，上述直读源码即证据基线；`API drilldown` 为模板未预置接口，本单机应用也不需要。设计中的复用符号、文件路径、字段名均已源码确认；唯一 `待验证` 项为 **构建期 Electron 离屏渲染 + ICO 封装**（R5）与 **Windows 全屏独占层叠表现**（R11/PU-1）。

---

## 3. 风险矩阵热力图

```
        I=1   I=2   I=3   I=4   I=5
L=5     .     .     .     .     .
L=4     .     .     .     .     .
L=3     .     .   R4,R5 R1,R2,R3 .
L=2     .    R14  R7,R8,  R6,R9  .
                  R10,R11
L=1     .    R13   R12    .     .
```

> 单元格为 R-ID；空为 `.`。无落入 Critical 区（L×I ≥ 15）的风险；High 集中在 L3×I4（R1/R2/R3）与 L3×I3（R4/R5）。

---

## 4. 风险登记册（Risk Register）

### R1 · 快捷键注册失败时旧快捷键被注销（旧缺陷复发）
- **维度**：D3 可靠性、D7 接口与集成　**严重度**：L3 × I4 = **High**
- **描述**：现状 `index.ts` 的 `applyWidgetShortcut` 先注销当前热键再注册新键，新键被占用/注册失败时旧键已失效、且 `currentWidgetShortcut=null`，用户无可用唤出快捷键；本次若不严格实现“先注册新键、失败保留旧键”与配置不写入，缺陷会残留。
- **受影响组件**：`WidgetShortcutManager`（T14）、`index.ts`（T15）、`SettingsPage.vue`/`useSettings`（T19/T20）、contracts §2.2；Trace D-SHK-01/D-SHK-02。
- **根因**：注册/注销顺序与失败分支未形成原子语义；`index.ts` 内联逻辑不可单测。
- **证据**：现状 [index.ts](file:///d:/utils/周报便签/src/main/index.ts) `applyWidgetShortcut`；design §1.2 #5、§3 D1、§6.2.1；contracts §2.2；tasks T14/T15/T29。
- **缓解**：预防：`WidgetShortcutManager.apply` 严格按 ①清除 ②同键短路 ③先 `register(new)` 失败即返回且不 `unregister(old)`/不写配置 ④成功后才 `unregister(old)` 与持久化；`init` 失败仅记 warn 且 `active=null`；T29 单测覆盖失败/成功/清除/启动失败；`SettingsPage` 失败展示旧键并提示。应急：若线上仍现异常，用户可重新录制或“恢复默认”，或删除 `app_setting.widget_shortcut` 后重启回退默认键。
- **残余严重度**：Medium（有明确顺序与单测，失败可见可恢复）　**优先级**：P0　**状态**：Open

### R2 · 宠物“恒置顶”与“不抢焦点”在多显示路径上互相破坏
- **维度**：D3 可靠性、D6 耦合与可维护性　**严重度**：L3 × I4 = **High**
- **描述**：宠物置顶需覆盖创建、`applyFormGeometry`、`setForm('pet')`、`restoreOnStartup`、`show(true)`、`applyState({visible:true})`、`hide/minimize` 恢复等多条路径；任一遗漏会退回 `normal`（被覆盖），任一误用 `show()/focus()` 会抢占用户输入焦点，直接违背 `desktop-pet` 核心场景。
- **受影响组件**：`WidgetWindowController`（T16/T17）、`PetView`（T23）、contracts §2.6/§2.7；Trace D-WIN-01/02/03/04。
- **根因**：单一窗口控制器同时承载卡片/宠物两形态与显隐/托盘/快捷键入口，置顶与焦点语义分散在多分支；现状三条路径显式 `setAlwaysOnTop(false)` 且 `setForm` 用 `showInactive`（诊断 D1/D2）。
- **证据**：[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L180-L192)、[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L240-L260)、[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts#L371-L424)；diagnosis-report §二/§三；design §3 D2/D3、§6.2.2 行为矩阵；contracts §7-2/§7-3；tasks T16/T17/T29。
- **缓解**：预防：集中行为矩阵定义 7 条入口路径；宠物分支恒 `setAlwaysOnTop(true,'screen-saver')` 且统一 `showInactive()`（`show(focus)` 对 pet 强制降级）；只有快捷键唤出卡片/托盘显示卡片走 `show()+focus()`；T16/T17 全部落代码，T29 扩展 Fake `BrowserWindow` 断言 `setAlwaysOnTop` 参数/level 与 `focus` 次数；人工验证 V1–V8（T30）。应急：若某路径异常，先以快捷键收起/展开 pets 重新应用几何，或重启应用（`restoreOnStartup` 固定 pet 路径）。
- **残余严重度**：Medium（多路径已集中与可测，系统层偶发兼容需人工确认）　**优先级**：P0　**状态**：Open

### R3 · schema v2 迁移与旧数据/旧幂等键兼容不足导致重复或漏提醒
- **维度**：D4 数据一致性与完整性、D1 功能覆盖　**严重度**：L3 × I4 = **High**
- **描述**：既有用户库含 `MON_FRI`/`FRI` 与仅 `fire_time` 的旧行，且升级当天可能已消费旧格式幂等键 `fired:YYYY-MM-DD:HH:mm`。若迁移未正确回填 `fire_times`/`weekday_scope` 或新判定只查新键，会出现升级后默认规则不触发（漏提醒）或同分钟再次提醒（重复提醒）。
- **受影响组件**：`schema.ts`/`migrate.ts`/`seed.ts`（T1/T2）、`SettingRepository`（T8）、`schedulerLogic`（T7）、`SchedulerService`（T11）；Trace D-DB-01/D-DB-02/D-DAO-01/D-SCH-01/D-SCH-02。
- **根因**：单表扩展 + 旧值格式与新 JSON/CSV 格式并存；升级路径与全新安装路径不同；幂等键从全局时点键改为每规则键。
- **证据**：[schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts)、[seed.ts](file:///d:/utils/周报便签/src/main/db/seed.ts)、[migrate.ts](file:///d:/utils/周报便签/src/main/db/migrate.ts)、[schedulerLogic.ts](file:///d:/utils/周报便签/src/main/services/schedulerLogic.ts)；design §3 D5/D7/D11、§6.3.1/§6.3.4、§6.11；contracts §3.1/§3.2、§7-4/§7-7；tasks T1/T2/T7/T11/T28。
- **缓解**：预防：`SCHEMA_V1` 不变、追加 `SCHEMA_V2`（ALTER + CASE UPDATE + `fire_times` 回填）；`parseWeekdayScope` 读取兼容旧值、`parseFireTimes` 容错脏数据；`planTick` 同时检查新键 `fired:date:time:ruleId` 与旧键 `fired:date:time`（旧键已消费则抑制该时点所有规则），新版本不再写旧键；T28 覆盖全新库、v1→v2 升级库、幂等重复启动与升级当天旧键已消费场景。应急：若迁移失败，事务回滚保持 `schema_version=1`，应用按旧表结构启动失败时记录日志并可由用户回退旧安装包（数据文件未被破坏，损坏时 `openDatabase` 已有备份重建机制）。
- **残余严重度**：Low（纯 SQL + 纯函数判定，可单测穷举）　**优先级**：P0　**状态**：Open

### R4 · 幂等键格式变更破坏 `deleteFiredBefore` 清理逻辑
- **维度**：D4 数据一致性与完整性、D8 可运维性　**严重度**：L3 × I3 = **High**
- **描述**：`SettingRepository.deleteFiredBefore` 用 `substr(key, 7, 10)` 取日期清理 60 天前的 `fired:%` 键。若新键把 `<ruleId>` 放在日期之前或改变 `fired:` 前缀，清理会失效，`app_setting` 中 `fired:` 键无限增长；或因误删正在使用的键导致重复提醒。
- **受影响组件**：`SettingRepository`（T8）、`schedulerLogic`（T7）、`SchedulerService`（T11）；Trace D-DAO-01/D-SCH-01/D-SCH-02。
- **根因**：键结构复用既有清理 SQL 的隐式位置约定（`fired:` 固定 6 字符、日期紧随其后 10 字符）。
- **证据**：[settingRepository.ts](file:///d:/utils/周报便签/src/main/repositories/settingRepository.ts) `deleteFiredBefore`；design §3 D7、§6.3.4 第 5 步；contracts §3.2；tasks T7/T8/T28。
- **缓解**：预防：新键格式固定为 `fired:<YYYY-MM-DD>:<HH:mm>:<ruleId>`（日期仍在第 7–16 字符），`deleteFiredBefore` SQL 不改；T28 新增清理测试（插入新旧键，cutoff 前删除、cutoff 后保留，含 `fired:<date>:summary`）；代码评审确认键拼装函数集中（`schedulerLogic` 导出/创建，不在多处手写）。应急：若格式偏离，应用启动清理无法回收旧键，可一次性手工清理 `app_setting WHERE key LIKE 'fired:%' AND substr(key,7,10) < cutoff`（风险低）。
- **残余严重度**：Low（格式单点 + 单测）　**优先级**：P0　**状态**：Open

### R5 · 图标多尺寸 ICO 构建脚本可在目标环境失败或小尺寸不可辨识
- **维度**：D11 技术与依赖、D12 交付与可行性　**严重度**：L3 × I3 = **High**
- **描述**：仓库无图像处理库；设计以既有 Electron 离屏渲染 SVG→PNG 并手写 ICO 容器封装 7 个尺寸。若离屏 `capturePage`/透明底渲染在 Electron 45.6.2 + 当前 Windows 环境不可用、ICO 帧头字段有误或 16/32px 笔画糊成一团，会阻塞安装包交付或产出不合格图标。该实现路径尚未实机验证（`待验证`）。
- **受影响组件**：`resources/icon.svg`/`icon-small.svg`（T24）、`scripts/build-icon.mjs`（T25）、`resources/icon.ico`、`mainWindow.ts`/`tray.ts`（T26）；Trace D-RES-01/D-RES-02。
- **根因**：自研构建脚本 + 二进制 ICO 封装未经验证；小尺寸矢量路径可辨识度依赖视觉设计。
- **证据**：`package.json` 无图像依赖（已核实 `node_modules` 无 `sharp`/`png-to-ico`）；`electron-builder.yml` 已引用 `resources/icon.ico`；design §3 D9、§6.5；contracts §5、§7-9；tasks T24/T25/T26/T33。
- **缓解**：预防：提供 `icon.svg`（主）与 `icon-small.svg`（≤32px 简化加粗）双源；脚本运行后输出各尺寸字节数并校验 ICO 目录含 7 条；`T25` 明确“失败即停并记录，不得静默缺尺寸”，并可按 design §6.5 回退为普通窗口 `capturePage` 或人工等价工具产出同规格 ICO；T26/T30/T33 人工核对 100%/125%/150%/200% 实际显示。应急：若脚本路线不可行，保留 SVG 源 + 人工工具产出 `icon.ico`（需在任务完成记录注明，并保证 7 尺寸与许可说明）；不改变 `electron-builder.yml` 引用关系。
- **残余严重度**：Medium（有回退路径，但图标视觉与构建环境需人工确认）　**优先级**：P0（首次产出前）　**状态**：Open

### R6 · 调度多条件判定与“多规则同时点聚合”逻辑错误
- **维度**：D1 功能覆盖、D2 可扩展性/性能　**严重度**：L2 × I4 = **Medium**
- **描述**：新判定同时包含星期多选、节假日否决、闭区间时段（含端点）、时点多选（可空）、停用、旧键兼容、多规则同时点聚合单次通知与汇总固定逻辑；任一组合处理反了会出现漏提醒、重复提醒或节假日误提醒。
- **受影响组件**：`schedulerLogic.ts`（T7）、`SchedulerService.tick`（T11）；Trace D-SCH-01/D-SCH-02。
- **根因**：多条件组合与“按规则幂等 vs 单次通知”的双层语义。
- **证据**：design §3 D7、§6.3.4/§6.3.5；contracts §3.2、§7-7；tasks T7/T11/T28；`reminder-schedule-config/spec.md` 全部 Scenario。
- **缓解**：预防：判定逻辑抽为纯函数（无 Electron/DB 依赖），入参 `ReminderSlot` 规范化；`isHoliday` 只做一票否决、星期由规则决定；T28 逐条覆盖 spec Scenario（默认/周末勾选/节假日/时段外/端点/空时点/停用/旧键已消费/多规则同时点/汇总/总开关）；tick 层只做映射、写全部 `reminderKeys` 后单次 notify。应急：若线上某规则异常，可通过设置页停用/删除该规则立即止血；调度每 20s 自愈。
- **残余严重度**：Low（纯函数可穷举测试）　**优先级**：P1　**状态**：Open

### R7 · 品牌/宠物素材的 IP 与许可合规风险
- **维度**：D10 合规与约束　**严重度**：L2 × I3 = **Medium**
- **描述**：需求要求不使用奶龙/DeepSeek 二创等 IP 角色，素材需可商用/可再分发或原创并留存来源/许可说明。若实现时误引入外来素材或未留档，构成合规风险；同时自绘造型的美术认可度存在主观风险（PU-2）。
- **受影响组件**：`PetMascot.vue`（T22）、`resources/icon.svg`/`icon-small.svg`（T24）、`resources/ASSETS-LICENSE.md`（T27）；Trace D-DOC-01/D-UI-05/D-RES-01。
- **根因**：创意素材来源与授权需要显式治理；内联 SVG/自绘路径降低风险但不等于自动留档。
- **证据**：`desktop-pet/spec.md` “素材许可合规”；C-6/C-10；design §3 D4/D9、§6.5；contracts §5、§7-10；tasks T22/T24/T27。
- **缓解**：预防：全部采用自绘原创内联 SVG/矢量路径，不引用任何第三方角色/字体/外链图片；`resources/ASSETS-LICENSE.md` 记录来源/许可/日期/无第三方 IP 声明；CSP 保持 `'self'`；T33 人工审阅确认。应急：若对造型有版权疑问，替换为更抽象的原创图形并更新许可说明（不影响组件接口）。
- **残余严重度**：Low（全原创 + 留档）　**优先级**：P2　**状态**：Open

### R8 · 规则配置 UI 与后端校验/状态口径漂移
- **维度**：D6 耦合与可维护性、D7 接口与集成　**严重度**：L2 × I3 = **Medium**
- **描述**：规则表单字段多（星期多选、起止时间、时点动态数组、启停），若前端与后端校验不一致、失败提示不展示或保存后列表未刷新，会导致用户困惑/误以为保存成功；空时点/删除确认等交互细节（PU-4/PU-5）也需一致。
- **受影响组件**：`shared/reminderRule.ts`（T5）、`ReminderRuleService`（T10）、`useSettings`（T19）、`ReminderRulesSection`/`ReminderRuleEditor`（T21）；Trace D-UI-01/D-UI-03/D-UI-04/D-SVC-02。
- **根因**：前后端双端校验与多处状态（列表/编辑态/saving）同步。
- **证据**：design §3 D8、§6.4.2；contracts §6.2/§6.3、§7-6；tasks T5/T19/T21/T28。
- **缓解**：预防：校验规则集中在 `src/shared/reminderRule.ts`，前端保存前调用、后端服务权威调用；失败消息原样内联展示；服务返回 DTO 后父组件统一 `loadReminderRules()` 刷新；空 `fireTimes` 允许并给出提示；T28 覆盖校验全分支，T30 人工验收 CRUD/启停/删除/校验。应急：若偶发状态不同步，重新进入设置页即重新加载列表。
- **残余严重度**：Low　**优先级**：P1　**状态**：Open

### R9 · 新增 IPC 通道/DTO 字段漏登记导致静默失败
- **维度**：D7 接口与集成、D6 耦合与可维护性　**严重度**：L2 × I4 = **Medium**
- **描述**：三个新通道 `reminder:listRules/saveRule/deleteRule` 需同时登记 `IpcContract`、`IPC_CHANNELS`、`validate.ts`、`channels/reminder.ts`、`register.ts` 注入与 preload 白名单派生；`SettingsDTO` 新字段需同步调用方。任一遗漏会造成 preload 拒绝通道、type 不匹配或运行时 undefined。
- **受影响组件**：`types.ts`（T4）、`validate.ts`（T12）、`channels/reminder.ts` + `register.ts`（T13）、`desktop.ts`（T18）；Trace D-IPC-01/D-IPC-02/D-UI-04。
- **根因**：IPC 登记面为多处显式登记（虽有 `IPC_CHANNELS` 单点与类型约束，但服务注入与 channel 注册仍需人工同步）。
- **证据**：design §1.2 #12、§6.1/§6.3.3；contracts §2.3–§2.5、§7-11；tasks T4/T12/T13/T18。
- **缓解**：预防：`types.ts` 单点登记 `IPC_CHANNELS` 派生 preload 白名单；`tsc --noEmit`/`vue-tsc` 兜底 `IpcContract` 缺项；T32 运行 `npm run typecheck` 与单测/构建；T28 调通道或服务层测试。应急：联调发现 `非法通道` 或 `undefined`，按契约补登记即可（改动集中于 T4/T12/T13/T18 四处）。
- **残余严重度**：Low　**优先级**：P0（编码首步集中完成）　**状态**：Open

### R10 · `summonedTop` 与 `pinned` 交互状态复杂导致置顶行为偏离预期
- **维度**：D4 数据一致性、D6 耦合与可维护性　**严重度**：L2 × I3 = **Medium**
- **描述**：卡片唤出置顶由内存 `summonedTop` 与持久化 `pinned` 共同决定；隐藏、收起、手动取消固定、托盘显示等动作需正确重置/组合，否则可能出现“取消固定后仍置顶”或“唤出卡片不置顶”。
- **受影响组件**：`WidgetWindowController`（T17）、`WidgetApp.vue`（既有 togglePin）、`SettingsPage`/`WidgetRoot`（既有）；Trace D-WIN-01/D-WIN-02。
- **根因**：一次性唤出语义与用户持久偏好共存，需明确状态机与重置时机。
- **证据**：design §3 D2/D3、§6.2.2 行为矩阵；contracts §2.6/§2.7、§7-2；tasks T17/T29。
- **缓解**：预防：按行为矩阵实现——`setForm('card')` 仅在 `forceTop` 时置 `summonedTop=true`；`hide()`/`setForm('pet')`/手动 `pinned` 补丁均清 `summonedTop`；`applyState({pinned})` 仅在卡片态生效并按 `state.pinned` 覆盖顶层；T29 单测覆盖“未固定唤出仍置顶 / 手动取消固定 / 隐藏再唤出 / 托盘显示”分支。应急：若用户对置顶状态困惑，可通过卡片图钉按钮手动固定/取消或收起展开重置。
- **残余严重度**：Low　**优先级**：P1　**状态**：Open

### R11 · 系统层表现（DPI/多显示器/全屏独占）仅能人工验收
- **维度**：D8 可运维性、D12 交付与可行性　**严重度**：L2 × I3 = **Medium**
- **描述**：Windows `screen-saver` 置顶对全屏独占应用（游戏/演示模式）不保证覆盖；宠物/图标在 125%/150%/200% 缩放、多显示器断开恢复下的观感只能人工确认；若验收失败需返工视觉或调整说明。
- **受影响组件**：`WidgetWindowController`（T16/T17）、`PetMascot.vue`（T22）、`icon.ico`（T25）；PU-1/PU-2/PU-3；Trace D-DEC-01/D-TEST-03。
- **根因**：操作系统窗口管理与显示缩放属运行时行为，单元测试（Node 环境、Fake 窗口）无法覆盖真实桌面合成。
- **证据**：design §1.2 #14/#16、§6.15；contracts §9；tasks T30/T33；补充设计约束 #1（`screen-saver`）。
- **缓解**：预防：spec 仅要求“所有普通应用窗口最前”，`screen-saver` 满足；T30 人工清单覆盖 V1–V8、DPI 四档、多屏回退、离线；T33 记录 PU-1~PU-3 结论；视觉源为矢量可快速调整。应急：若全屏独占需覆盖，评估 Win32 置顶/全屏检测方案属新需求（高风险高成本），当前作为 Accepted 已知限制；视觉不认可仅改 SVG/CSS 不影响契约。
- **残余严重度**：Medium（产品接受范围）/ Low（普通窗口场景）　**优先级**：P2　**状态**：Open（PU-1 部分 **Accepted**：仅承诺普通应用窗口）

### R12 · 运行期零网络约束被新资源无意破坏
- **维度**：D10 合规与约束、D9 资源与成本　**严重度**：L1 × I3 = **Low**
- **描述**：若宠物/图标实现误用外链图片、远程字体或构建脚本运行期请求，将违反“运行期零网络”硬约束（C-6）。
- **受影响组件**：`PetMascot.vue`（T22）、`PetView.vue`（T23）、`resources/icon*`、CSP；Trace D-UI-05/D-RES-01。
- **根因**：素材引入与渲染资源路径容易默认外链。
- **证据**：`index.html`/`widget.html` CSP `default-src 'self'; img-src 'self' data:`；design C-6/C-13、§6.5；contracts §5、§7-10；tasks T22/T24/T33。
- **缓解**：预防：宠物用内联 SVG + scoped CSS，图标为本地文件；不新增字体/远程 URL；CSP 不放宽；图标脚本仅本地 Electron 渲染；T33 断网运行核验并检索 `http(s)://` 新增引用。应急：若发现外链，移除并改为本地资源，重新执行离线验证。
- **残余严重度**：Low　**优先级**：P2　**状态**：Open

### R13 · Windows 快捷方式/托盘图标缓存显示旧图标
- **维度**：D11 技术与依赖、D8 可运维性　**严重度**：L1 × I2 = **Low**
- **描述**：覆盖安装或替换 `resources/icon.ico` 后，Windows 图标缓存/任务栏缓存可能短时显示旧深蓝图标，造成“未生效”误判。
- **受影响组件**：`resources/icon.ico`（T25）、`electron-builder.yml` 安装包（T26）；Trace D-RES-02。
- **根因**：Windows Shell 图标缓存独立于应用资源。
- **证据**：design §3 D10、§6.4.4、§6.12 R13；tasks T26/T33。
- **缓解**：预防：T30/T33 人工验收明确“卸载旧版后全新安装并重启应用/必要时重启资源管理器或重新登录”；确认安装包与运行时 `extraResources` 均携带新 `icon.ico`。应急：清图标缓存或重启资源管理器；属系统缓存行为，不在代码强行刷系统缓存。
- **残余严重度**：Low　**优先级**：P3　**状态**：Open

### R14 · 窗口状态持久化写库失败阻断交互
- **维度**：D3 可靠性、D4 数据一致性　**严重度**：L2 × I2 = **Medium**
- **描述**：`WidgetWindowController.persist()/persistPet()` 同步调用 `settings.set`（SQLite 写入）；若数据库忙/异常，当前实现无捕获，可能在切换形态/移动时抛错导致操作中断（本次新增 `summonedTop` 逻辑在 `setForm` 中触及持久化路径，需防御）。
- **受影响组件**：`widgetWindow.ts`（T16/T17）、`SettingRepository`；Trace D-WIN-01/D-WIN-03。
- **根因**：窗口交互与配置持久化耦合在同一同步调用链，缺少持久化异常兜底。
- **证据**：[widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) `persist()`/`persistPet()`；`db/index.ts` `busy_timeout=3000`；design §6.10 异常表；tasks T16/T17。
- **缓解**：预防：在 `persist()/persistPet()` 外层 `try/catch` 捕获并 `logger.warn`，不阻断 `setForm/toggleForm/applyState` 返回（窗口状态本次会话内存生效，下次写成功覆盖）；T16/T17 验收包含此防御；单测可验证持久化抛错时 `toggleForm` 仍返回正确 `WidgetStateDTO`。应急：用户重启后按默认/上次成功值恢复。
- **残余严重度**：Low　**优先级**：P1　**状态**：Open

---

## 5. 风险热点

按（关联风险数 × 最高严重度）排序：

- **提醒数据 + 调度链路**（`schema.ts/migrate.ts/seed.ts`、`SettingRepository`、`schedulerLogic.ts`、`SchedulerService`）：关联 R3(High)、R4(High)、R6(Medium)、R8(Medium) —— **最高风险聚集区，优先完成迁移/幂等/判定单测（T28）**。
- **`WidgetWindowController` 窗口状态机**（含快捷键唤出、宠物置顶、显隐/恢复）：关联 R2(High)、R10(Medium)、R14(Medium) —— **核心可用性区，需扩展 Fake 窗口断言与人工 V1–V8 验证（T29/T30）**。
- **快捷键注册管理**（`WidgetShortcutManager`/`index.ts`/设置页）：关联 R1(High) —— **缺陷修复闭环，必须单测失败保留旧键（T29）**。
- **图标与宠物资源**（`scripts/build-icon.mjs`、`resources/icon*`、`PetMascot.vue`）：关联 R5(High)、R7(Medium)、R12(Low)、R13(Low) —— **交付可行性与合规区，需脚本验收 + 人工视觉/DPI/离线确认**。
- **设置页规则配置 + IPC 契约**（`types.ts`/`validate.ts`/`channels/reminder.ts`/`ReminderRulesSection`/`ReminderRuleEditor`）：关联 R9(Medium)、R8(Medium) —— **改动面广但机械，靠单点登记 + typecheck + 共用校验降低风险**。

---

## 6. 级联失效分析

```mermaid
flowchart LR
  A["applyWidgetShortcut 仍先注销旧键 (R1)"] --> B["新键被占用注册失败"]
  B --> C["旧键已失效、无可用唤出快捷键"]
  C --> D["快捷键唤出核心场景不可用，用户需重录/恢复默认"]

  E["宠物显示路径遗漏置顶或误 focus (R2)"] --> F["宠物被窗口覆盖 或 抢占用户输入焦点"]
  F --> G["desktop-pet 核心场景失败（可用性/体验回退）"]

  H["SCHEMA_V2 回填/兼容缺失 (R3)"] --> I["默认规则漏触发 或 升级当天重复提醒"]
  I --> J["用户被重复打扰或错过提醒，需人工调整规则"]

  K["幂等键日期段位改变 (R4)"] --> L["fired: 键清理失效 / 误删"]
  L --> M["app_setting 无限增长 或 重复提醒"]

  N["图标脚本离屏渲染/ICO 封装失败 (R5)"] --> O["无法产出 7 尺寸 icon.ico"]
  O --> P["安装包构建阻塞 或 退回旧图标"]
```

> 影响最重的级联链为 E→G（宠物置顶/焦点同时破坏核心场景）与 H→J（升级后提醒行为异常）；两条链均为确定性实现/迁移逻辑，已配套 T16/T17/T28/T29 断言与 P0 前置条件，可一次性消除至 Medium/Low。

---

## 7. 缓解路线图（按编码阶段）

| 优先级 | 时机 | 风险 | 缓解动作 | 负责 |
|---|---|---|---|---|
| P0 | **编码前/编码首步** | R1、R2、R3、R4、R5、R9 | 集中完成 T4/T12/T13 契约登记；T14/T15 注册顺序；T16/T17 窗口置顶/焦点状态机；T1/T2/T8 迁移与仓储；T7/T11 判定与键格式；T24/T25 图标产出并实测 7 尺寸 | 待分配（编码分身） |
| P1 | 编码中 | R6、R8、R10、R14 | 纯函数判定与全 Scenario 单测；共享校验前后端一致；`summonedTop` 状态矩阵单测；`persist()` 异常兜底 | 待分配 |
| P2 | 编码后/上线前 | R7、R11、R12 | 许可声明与素材审阅；人工清单 V1–V8、DPI 四档、多屏与离线；记录 PU-1~PU-3 结论 | 待分配 |
| P3 | 按需 | R13 | 全新安装/重启应用核验图标；必要时人工清系统图标缓存并记录 | 待分配 |

---

## 8. 待确认项与交付风险

将 design §6.15 与 contracts §9 的待确认项逐条映射为交付风险：

- **PU-1**「Windows 全屏独占应用下 `screen-saver` 置顶是否覆盖」 → 交付风险：**低/已接受范围**（spec 仅要求“普通应用窗口最前”；全屏独占为 OS 限制）→ 建议：T33 人工验证记录，不阻塞编码；如需覆盖另立需求。
- **PU-2**「新 logo 与宠物原创视觉的最终美术/文案认可」 → 交付风险：**中（主观验收可能返工）** → 建议：T24/T22 产出后先给需求提出者审阅 SVG/渲染图，再进入打包（不改变接口/契约）。
- **PU-3**「125%/150%/200% 系统缩放下的最终观感」 → 交付风险：**低（矢量可调）** → 建议：T30/T33 人工逐档核验。
- **PU-4**「规则允许保存空 `fireTimes` 是否最终产品接受」 → 交付风险：**低（有 spec 场景支撑）** → 建议：按当前设计允许空数组；若产品改口径需同步改契约 §2.4 与调度测试，不阻塞编码。
- **PU-5**「规则删除二次确认文案/交互风格」 → 交付风险：**极低（样式细节）** → 建议：先用 `window.confirm`，refine 可微调。

汇总：`待确认` 总数 **5**，其中**阻塞编码 0**；PU-2 建议在图标/宠物交付时点做一次需求侧审阅。

---

## 9. Go/No-Go 闸口建议

- **结论**：**`Proceed-with-Conditions`**
- **判定依据**：Critical **0** / High **5**（R1–R5）；风险热点 5 个；高危级联链 2 条（R1→快捷键不可用、R2→宠物核心场景失效）；所有 High 均有确定性实现缓解与单测/人工验证任务，无架构根本缺陷、无需求未覆盖。
- **前置条件清单（下游编码强制 gate-in）**：
  1. **【P0·R1】** 实现 `WidgetShortcutManager` 严格“先注册新键、失败保留旧键且不写配置”，并完成 T29 单测（失败/成功/清除/启动失败路径）；`SettingsPage` 失败提示回显旧键（T20）。
  2. **【P0·R2】** `WidgetWindowController` 所有宠物路径恒 `setAlwaysOnTop(true,'screen-saver')` 且不调用 `focus()`（统一 `showInactive`），仅快捷键唤出卡片/托盘显示卡片 `show()+focus()`；T16/T17 完成，T29 扩展 Fake `BrowserWindow` 断言 `alwaysOnTop` level 与 `focus` 调用次数通过。
  3. **【P0·R3/R4】** `SCHEMA_V2`（ALTER + 旧值改写 + `fire_times` 回填）与 `seed` 完成，迁移 SQL 草案落盘；幂等键固定为 `fired:<date>:<time>:<ruleId>` 且兼容旧键 `fired:<date>:<time>`；T28 覆盖全新库、v1→v2 升级、重复迁移、`deleteFiredBefore` 新键清理与旧键兼容全部通过。
  4. **【P0·R5】** 执行 `npm run build:icon` 成功产出包含 16/24/32/48/64/128/256 全部 7 个尺寸的 `resources/icon.ico`，人工确认 16/32 可辨识与 100%/125%/150%/200% 清晰；如脚本失败按 design §6.5 回退不得静默缺尺寸。
  5. **【P0·R9】** 三个新 IPC 通道在 `types.ts`（`IpcContract`/`IPC_CHANNELS`）、`validate.ts`、`channels/reminder.ts`、`register.ts`、`desktop.ts` 全链路登记，`npm run typecheck` 与 `npm test` 通过。
  6. **【P1·R6/R8/R10/R14】** 编码中落实：调度全 Scenario 单测、共用校验模块、`summonedTop` 状态矩阵测试、`persist()` 异常兜底。
  7. **【P2·R7/R11/R12】** 上线前完成：`resources/ASSETS-LICENSE.md`、人工验证清单（V1–V8/DPI/多屏/离线）与 T33 验收记录（含 PU-1~PU-3 结论）；PU-2 视觉认可在打包前完成。
- **建议下一步**：满足上述 P0 前置条件后进入编码（编码分身消费 `tasks.md` 的 `Trace:` D-* 与本案 §9 前置条件）；P1/P2 在编码与上线前按路线图落实；无 Hold 必要。

---

## 10. 附录：评估证据日志

- **现实校验（源码实读，design 假设已验证）**：
  - 窗口与快捷键：`src/main/windows/widgetWindow.ts`（`toggleForm`/`setForm`/`applyFormGeometry`/`applyState`/`show`/`hide`/`restoreOnStartup`/`persist`）、`src/main/index.ts`（`applyWidgetShortcut` 内联、`DEFAULT_WIDGET_SHORTCUT`）、`src/main/windows/mainWindow.ts`（无 `icon` 字段）✅
  - 设置页与状态：`src/renderer/pages/SettingsPage.vue`（录制/清除/无恢复默认/无无效组合提示）、`src/renderer/stores/useSettings.ts`、`src/renderer/api/desktop.ts`、`src/main/ipc/channels/settings.ts`、`src/main/ipc/validate.ts`、`src/main/ipc/handle.ts`、`src/preload/index.ts` ✅
  - 数据与调度：`src/main/db/schema.ts`（`reminder_setting` 5 列）、`migrate.ts`（`MIGRATIONS=[SCHEMA_V1]`）、`seed.ts`（MON_FRI/FRI 三行）、`repositories/settingRepository.ts`（`deleteFiredBefore` 的 `substr(key,7,10)`、`listReminderSettings`）、`services/schedulerLogic.ts`（`inScope`/`planTick`）、`services/schedulerService.ts`、`services/holidayService.ts`（`isNonWorkday`）、`services/reminderPayloadService.ts` ✅
  - 渲染与宠物：`src/renderer/PetView.vue`（todo 字样+圆点、指针状态机）、`src/shared/petView.ts`、`src/renderer/WidgetRoot.vue`、`src/renderer/WidgetApp.vue`（pin/collapse）✅
  - 资源与构建：`resources/icon.ico` 存在；`electron-builder.yml`（`win.icon`、`extraResources`、NSIS 快捷方式）；`src/main/utils/resources.ts`；`src/main/system/tray.ts`；`package.json`（依赖与 scripts，无图像处理库）；`node_modules` 无 `sharp`/`png-to-ico` ✅
  - 测试：`tests/unit/schedulerTick.spec.ts`、`widgetWindow.spec.ts`（Fake `setAlwaysOnTop` 空实现）、`petView.spec.ts`、`holidayService.spec.ts`、`vitest.config.ts`（`tests/**/*.spec.ts`）✅
  - 诊断报告：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/diagnosis-report.md`（D1/D2 根因与测试缺口）✅
- **引用定位**：design §1.2、§3 D1–D12、§6.2/§6.3/§6.4/§6.5/§6.10/§6.11/§6.12/§6.15/§6.16；contracts §2.1–§2.12、§3、§5、§7、§9；tasks T1–T33。
- **`待验证` 假设清单**（需人工/工具补证）：
  1. `scripts/build-icon.mjs` 在当前 Windows + Electron ^45.6.2 环境下的离屏 `capturePage` 输出与手写 ICO PNG 帧兼容性（T25 实机运行验证，R5）。
  2. 全屏独占应用下的 `screen-saver` 层叠表现（T33 人工验收，R11/PU-1）。
  3. 宠物/图标在 125%/150%/200% 系统缩放下的真实观感（T30/T33 人工验收，PU-3）。
- **自检锚点 A1–A12**：A1 需求覆盖 ✅（4 个 capability/12 验证项均映射到 design/contracts/tasks）；A2 证据支撑 ✅；A3 禁止编造 ✅（唯一待验证项已标注）；A4 严重度有依据 ✅；A5 关键缓解可执行 ✅；A6 关联 D-* Trace ✅；A7 热点已识别 ✅；A8 级联已梳理 ✅；A9 待确认项全部映射 ✅；A10 12 维度全覆盖 ✅；A11 Go/No-Go 与前置条件明确 ✅；A12 客观平衡 ✅（Critical 0、High 5 均有确定性缓解，无危言耸听/走过场）。

---

## 附：12 维度覆盖结论

| 维度 | 评估结论 | 关联风险 |
|---|---|---|
| D1 功能充分性与需求覆盖 | 4 个 spec 的 Requirement/Scenario 均被 design 决策与实现义务覆盖；无需求缺口；边界与异常场景已列单测/人工验证 | R6、R11 |
| D2 可扩展性与性能 | 单机规则数量级小（个位数行），20s tick 扫描 + 纯函数判定开销可忽略；无 N+1/远程调用；宠物用内联 SVG+CSS 动画无额外资源加载；无显著扩展性风险 | —（低） |
| D3 可靠性、可用性与容错 | 主要可靠性风险在快捷键注册失败保留旧键、宠物置顶/焦点路径、持久化写库异常；均有单测/防御缓解 | R1、R2、R14 |
| D4 数据一致性与完整性 | schema v2 迁移与旧数据/旧幂等键兼容、键格式与清理 SQL、`summonedTop`/`pinned` 状态一致是核心；已有迁移 SQL、双键兼容、状态矩阵与单测 | R3、R4、R10 |
| D5 安全与隐私 | 无账号/敏感信息/外部网络；新 IPC 均经白名单 + `validate.ts` + 服务层共享校验；无 SQL 拼接注入（prepared statements）；CSP 不放宽；无独立安全风险 | —（低） |
| D6 耦合、内聚与可维护性 | 将快捷键注册抽离为 `WidgetShortcutManager`、调度判定抽为纯函数、校验放共享模块，降低耦合；`WidgetWindowController` 职责较集中但沿用既有单窗口模型，行为矩阵与单测约束 | R2、R8、R10 |
| D7 接口与集成 | 签名兼容（`settings:get` 仅追加字段、`setWidgetShortcut` 语义强化、新增三通道）；风险在登记面遗漏与 `widget:setState/setForm` 语义理解偏差，已列落点与测试 | R1、R9、R10 |
| D8 可运维性与可观测性 | 关键失败路径（注册失败、迁移、窗口几何、消息通知、持久化）有日志或返回值；无远程监控属单机产品常态；幂等键清理与图标缓存需验证 | R4、R11、R13 |
| D9 资源、容量与成本 | 图标 7 帧 + SVG 体积小；宠物内联 SVG 无额外图片；调度无全表扫描；`fired:` 键 60 天清理降低增长；无显著资源风险 | R12（低） |
| D10 合规与约束 | 素材原创与许可说明、运行期零网络、CSP、本地打包均在设计闭环；风险在素材留档遗漏与误引外链 | R7、R12 |
| D11 技术与依赖 | 不新增运行期依赖；图标构建脚本复用既有 Electron、ICO 封装为自研构建期逻辑（唯一需实机验证项）；无可疑第三方/EOL 风险 | R5、R13 |
| D12 交付与可行性 | 改动跨 4 模块但任务已拆到文件/方法级；`待确认` 5 项均非阻塞编码；图标脚本与系统层视觉需人工验收；总体可行 | R5、R11 |

> 评估结束。本闸口只产出风险评估与 Go/No-Go 建议，不修改 design/contracts/tasks，不参与编码。
