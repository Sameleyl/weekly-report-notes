# Apply 报告 — shortcut-pet-reminder-redesign（前端渲染层续接）

> 执行日期：2026-12-18
> design-mode：direct
> 仓库：`weekly-report-notes`（`./`，fullstack；本轮只改渲染层 `src/renderer/`）
> 范围：T18–T23 前端渲染层实现 + T30–T32 前端可完成测试/文档产物（T33 前端可完成静态核对与待确认记录，人工真机验收待用户执行）

## 1. 变更摘要

- `src/renderer/api/desktop.ts`：新增 `listReminderRules` / `saveReminderRule` / `deleteReminderRule` 三个 IPC 封装。
- `src/renderer/stores/useSettings.ts`：改为共享 store（`useSettingsStore` + `useSettings`），新增规则状态与加载/保存/删除动作；`load()` 并行加载设置与规则，规则失败不阻断设置页；快捷键保存同步 `widgetShortcutRegistered`。
- `src/renderer/pages/SettingsPage.vue`：完善快捷键展示/录制引导/非法组合内联提示/失败保留/恢复默认/清除说明；移除静态 11:30/16:30 行；挂载“待办提醒规则”分组并更新 intro/文案。
- `src/renderer/components/ReminderRulesSection.vue`（新增）：规则列表、启停、编辑、删除确认、空态、错误重试。
- `src/renderer/components/ReminderRuleEditor.vue`（新增）：星期多选、时段、时点增删、启用开关、共享校验内联报错。
- `src/renderer/components/PetMascot.vue`（新增）：自绘原创内联 SVG 宠物（56×56）+ hover/press 轻量动画 + `prefers-reduced-motion` 降级 + 状态点/数量角标。
- `src/renderer/PetView.vue`：替换为 `PetMascot`，`openCount` 由 `todo:list {filter:'open'}` 驱动并订阅 `todo:changed`，保留拖拽/单击/键盘行为与位置持久化。
- `src/renderer/styles/base.css`：`.pet` 容器改为透明居中，移除旧 `pet-label`/`pet-dot` 样式。
- 测试与文档：`tests/unit/petView.spec.ts` 新增 `resolvePetVisual` 用例；新增人工验证清单、E2E 用例清单、测试报告、人工验收记录（前端可完成部分）。

## 2. Review 入口

- 主窗口页面入口：`src/renderer/pages/SettingsPage.vue`（设置页）
- 桌面组件页面入口：`src/renderer/WidgetRoot.vue` → `src/renderer/PetView.vue` / `WidgetApp.vue`
- 渲染层 IPC 入口：`src/renderer/api/desktop.ts`
- 共享状态：`src/renderer/stores/useSettings.ts`
- 样式基线：`src/renderer/styles/base.css`、`openspec/.project-frontend/theme-palette.md`

## 3. 验证结果

- `npm test`：10 个测试文件 / 95 个用例全部通过。
- `npm run typecheck`：通过。
- `npm run build`：通过。
- `npm run build:win`：未执行（见测试报告“未执行项与人工待验证项”）。
- 自检：`openspec/.project-frontend/self-check/2026-12-18-shortcut-pet-reminder-redesign.md`（三维度通过，无 blocker/major；T33 人工验收为待人确认项）。
- verify：`openspec/.project-frontend/verify/2026-12-18-shortcut-pet-reminder-redesign-r1.md`。

## 4. 人工配置总览

- 本变更前端切片无需页面网关/BSV/CSF/ET 配置；无 DDL 执行。
- 需人工执行：`npm run build:win`（安装包/快捷方式图标验收）、真机人工验证清单（`test-cases/weekly-report-notes/manual-validation.md`）、PU-1~PU-5 确认（`reports/weekly-report-notes/manual-acceptance-notes.md`）。

## 5. 执行边界与说明

- 本轮按用户指令仅实现前端渲染层剩余任务，不改动主进程/数据库/部署；主进程层 T1–T17 与后端单测 T28–T29 已在既有工作区完成并回归通过。
- 技能初始化 48h 节流返回 `EXPIRED`，按用户“不调用 AskUserQuestion”约束跳过技能更新询问。
- 当前会话未暴露 GitNexus MCP 工具，无法调用 `gitnexus_impact` / `gitnexus_detect_changes`；已通过精确读取、类型检查、全量单测、构建与 `git diff --stat` 做范围核对。
- T33 真机人工验收未由 AI 伪造执行，保持未勾选；前端可完成的静态核对与待确认记录已落盘。
