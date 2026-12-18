<!--
【文档说明】
承载内容：desktop-widget-pet 变更专属上下文索引
内容来源：2026-12-11 用户口述需求（本会话）+ proposal/specs 已确认口径
对 Agent 的意义：处理本 change 的 design/tasks/apply 时，先读本 README，再按需加载下列文件
加载建议：命中本 change 名时加载；具体文件按阶段与问题按需读取
-->

# desktop-widget-pet — 变更专属上下文

> 本变更是 [desktop-widget](file:///d:/utils/周报便签/openspec/changes/desktop-widget/proposal.md) 的增量增强：为其新增"宠物浮标收起态"。组件本体、待办增删改查、分组、卡片持久化、右键菜单等既有能力不变。

## 文件清单

| 文件 | 内容 | 建议加载阶段 |
| --- | --- | --- |
| [补充需求澄清（requirements-clarification）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/desktop-widget-pet/补充需求澄清（requirements-clarification）.md) | 宠物浮标形态、状态圆点语义、启动默认形态、切换方式、拖动与持久化等已确认口径 | proposal / specs / design |

## 既有实现锚点（只读参考）

| 位置 | 说明 |
| --- | --- |
| [src/main/windows/widgetWindow.ts](file:///d:/utils/周报便签/src/main/windows/widgetWindow.ts) | 组件窗口控制器：无边框透明、最小尺寸 260×220、位置/宽度/不透明度/置顶持久化、显隐与托盘联动 |
| [src/renderer/WidgetApp.vue](file:///d:/utils/周报便签/src/renderer/WidgetApp.vue) | 组件完整卡片渲染视图（分组、行内编辑、右键菜单） |
| [src/main/index.ts](file:///d:/utils/周报便签/src/main/index.ts) | 全局快捷键（默认 `CommandOrControl+Alt+W`，当前语义为"显示并置前"）、托盘装配、WidgetWindowController 实例化 |

## 加载建议

1. 先读本 README 与本目录澄清文件，再按阶段加载通用 context：
   - 数据模型：`data/核心数据模型（data-model）/概览与实体关系（summary）.md`
   - 既有能力/窗口：`system/系统整体架构（architecture-overview）.md`
2. 待办查询与广播口径复用既有 `todo:*` 通道与 `todo:changed` 事件，本变更不新增数据接口。
