# 人工配置 / 人工验证清单 — shortcut-pet-reminder-redesign（前端渲染层续接）

> 日期：2026-12-18

## 1. 人工配置

- 本轮前端切片无页面网关 / BSV/CSF / ET 后台调度配置需求。
- 无 DDL 执行需求（schema v2 迁移随应用启动自动执行，执行前需按 T3 说明征询用户同意）。

## 2. 人工执行项

| # | 动作 | 说明 | 关联任务 |
| --- | --- | --- | --- |
| 1 | 执行 `npm run build:win` | 本轮未执行 NSIS 打包；打包后核验安装包、桌面快捷方式、开始菜单、托盘与窗口图标 | T32 / T33 |
| 2 | 按 `test-cases/weekly-report-notes/manual-validation.md` 逐项验证 | 覆盖快捷键真实注册/冲突、窗口置顶与焦点、任务栏/Win+D、宠物视觉与互动、DPI 缩放、规则调度与系统通知、断网零网络 | T30 / T33 |
| 3 | 回填 `reports/weekly-report-notes/manual-acceptance-notes.md` | 记录人工验收结果、证据与未通过项回退/修正方案 | T33 |
| 4 | 确认 PU-1 ~ PU-5 | PU-1 全屏独占置顶表现、PU-2 宠物/logo 美术认可、PU-3 DPI 观感、PU-4 空时点规则长期保留、PU-5 删除确认文案/交互 | T33 |

## 3. 门禁说明

- 不伪造人工验收与打包结果；T33 保持未勾选，待人工完成后更新。
