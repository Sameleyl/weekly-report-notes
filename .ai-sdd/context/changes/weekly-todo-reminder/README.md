<!--
【文档说明】
承载内容：weekly-todo-reminder 变更专属上下文索引
内容来源：.ai-sdd/requirements/weekly-todo-reminder/discover-2026-12-09.md（已确认）
对 Agent 的意义：处理本 change 的 proposal/specs/design/tasks/apply 时，先读本 README，再按需加载下列文件
加载建议：命中本 change 名时加载；具体文件按阶段与问题按需读取
-->

# weekly-todo-reminder — 变更专属上下文

## 文件清单

| 文件 | 内容 | 建议加载阶段 |
| --- | --- | --- |
| [补充设计约束（design-constraints）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/weekly-todo-reminder/补充设计约束%EF%BC%88design-constraints%EF%BC%89.md) | 运行形态、常驻托盘、通知交互、存储、调度、节假日的已确认技术约束 | proposal / design |
| [补充需求澄清（requirements-clarification）.md](file:///d:/utils/周报便签/.ai-sdd/context/changes/weekly-todo-reminder/补充需求澄清%EF%BC%88requirements-clarification%EF%BC%89.md) | 提醒日、待办字段、周口径、顺延呈现、周汇总产出等已确认口径 | proposal / specs |

## 加载建议

1. 先读本 README 与本目录两个文件，再按阶段加载通用 context：
   - 业务流程：`business/业务流程描述（business-process）.md` 的 BP-001 / BP-002
   - 业务规则：`business/业务规则与核验体系（business-rules）.md` 的 BR-001~BR-004
   - 术语：`business/领域术语与业务对象（domain-glossary）.md`
   - 数据模型：`data/核心数据模型（data-model）/概览与实体关系（summary）.md`
   - 系统架构：`system/系统整体架构（architecture-overview）.md`
2. 本 change 无原型图文件；界面结构由 design 阶段产出。
