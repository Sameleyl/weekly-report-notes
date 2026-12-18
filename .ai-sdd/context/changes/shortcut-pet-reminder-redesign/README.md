<!--
【文档说明】
承载内容：shortcut-pet-reminder-redesign 变更专属上下文索引
内容来源：.ai-sdd/requirements/shortcut-pet-reminder-redesign/discover-2026-12-17.md（第 1 轮，含默认值）
对 Agent 的意义：处理本 change 的 proposal/specs/design/tasks/apply 时，先读本 README，再按需加载下列文件
加载建议：命中本 change 名时加载；具体文件按阶段与问题按需读取
-->

# shortcut-pet-reminder-redesign — 变更专属上下文

> 本变更是在 `weekly-todo-reminder`、`desktop-widget`、`desktop-widget-pet` 三个既有未归档变更之上的**增量改造**：快捷键自定义与置顶展开修复、宠物形态实时置顶修复、提醒规则灵活配置、exe 图标 logo 与桌面宠物重设计。既有待办 CRUD、周汇总、托盘、开机自启、零网络等能力保持不变。

## 文件清单

| 文件 | 内容 | 建议加载阶段 |
| --- | --- | --- |
| [补充需求澄清（requirements-clarification）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/补充需求澄清（requirements-clarification）.md) | 时间段语义、快捷键行为、宠物素材来源、R1 范围、互动范围、周汇总范围等澄清结论（含默认值与待确认标记） | proposal / specs |
| [补充设计约束（design-constraints）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/补充设计约束（design-constraints）.md) | pet 置顶级别、快捷键展开置顶、提醒配置数据模型、exe 图标交付、节假日优先级、零网络硬约束 | proposal / design |
| [prototype/](file:///d:/utils/周报便签/.ai-sdd/context/changes/shortcut-pet-reminder-redesign/prototype/README.md) | logo 参考方向与宠物重设计方向（文字化原型） | proposal / design |

## 既有实现锚点（只读参考）

| 位置 | 说明 |
| --- | --- |
| [src/main/windows/widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) | 组件窗口控制器：pet/card 双形态，`applyFormGeometry` 对 pet 调用 `setAlwaysOnTop(false)`（R3 现状缺陷）；`toggleForm()` 可见时 pet↔card 切换（R2 现状） |
| [src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts) | 全局快捷键注册（默认 `CommandOrControl+Alt+W`），回调 `widgetWindow.toggleForm()` |
| [src/renderer/pages/SettingsPage.vue](file:///d:/utils/周报便签/src/renderer/pages/SettingsPage.vue) | 已存在"唤出快捷键"录制 UI（修改/清除/组合键校验）；提醒时间为静态文本 11:30 / 16:30 |
| [src/main/services/schedulerLogic.ts](file:///d:/utils/周报便签/src/main/services/schedulerLogic.ts) | `inScope` 仅支持 `MON_FRI` / `FRI`；`planTick` 有 `isNonWorkday` 前置排除、summary 硬编码 `isFriday` |
| [src/main/services/schedulerService.ts](file:///d:/utils/周报便签/src/main/services/schedulerService.ts) | 每 20 秒 tick 调度服务 |
| [src/main/db/schema.ts](file:///d:/utils/周报便签/src/main/db/schema.ts) | `reminder_setting(id, kind, fire_time, weekday_scope, enabled)`；`app_setting` |
| [src/main/db/seed.ts](file:///d:/utils/周报便签/src/main/db/seed.ts) | 种子：`reminder_1130`(MON_FRI)、`reminder_1630`(MON_FRI)、`summary_fri_1630`(FRI) |
| [src/renderer/PetView.vue](file:///d:/utils/周报便签/src/renderer/PetView.vue) | 宠物浮标当前为 `todo` 字样 + 状态小圆点，支持拖拽与单击展开 |
| [electron-builder.yml](file:///d:/utils/周报便签/electron-builder.yml) | `win.icon: resources/icon.ico`，安装包名 `周报便签-Setup-${version}.exe` |

## 加载建议

1. 先读本 README 与上表文件，再按阶段加载通用 context：
   - 数据模型：`data/核心数据模型（data-model）/概览与实体关系（summary）.md`
   - 业务规则：`business/业务规则与核验体系（business-rules）.md`
   - 系统架构：`system/系统整体架构（architecture-overview）.md`
2. 三个既有变更的 proposal/specs 为行为基线：`openspec/changes/weekly-todo-reminder/`、`desktop-widget/`、`desktop-widget-pet/`。
