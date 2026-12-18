<!--
【文档说明】
承载内容：desktop-widget 变更专属上下文索引
内容来源：.ai-sdd/requirements/desktop-widget/discover-2026-12-10.md（已确认）
对 Agent 的意义：处理本 change 的 proposal/specs/design/tasks/apply 时，先读本 README，再按需加载下列文件
加载建议：命中本 change 名时加载；具体文件按阶段与问题按需读取
-->

# desktop-widget — 变更专属上下文

## 文件清单

| 文件 | 内容 | 建议加载阶段 |
| --- | --- | --- |
| [补充设计约束（design-constraints）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/desktop-widget/补充设计约束（design-constraints）.md) | 组件窗口形态、生命周期、显隐、编辑交互、数据同源、持久化、视觉等已确认技术约束 | proposal / design |
| [补充需求澄清（requirements-clarification）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/desktop-widget/补充需求澄清（requirements-clarification）.md) | 展示范围、历史未完成口径、新增/编辑/删除交互、界面布局要点等已确认口径 | proposal / specs |

## 加载建议

1. 先读本 README 与本目录两个文件，再按阶段加载通用 context：
   - 数据模型：`data/核心数据模型（data-model）/概览与实体关系（summary）.md`
   - 业务规则：`business/业务规则与核验体系（business-rules）.md`
   - 系统架构：`system/系统整体架构（architecture-overview）.md`
   - 既有实现参考：`.ai-sdd/artifacts/changes/weekly-todo-reminder/`（窗口、IPC、todo 持久化快照）
2. 本 change 无原型图文件；界面结构见"补充需求澄清"的界面布局要点。
