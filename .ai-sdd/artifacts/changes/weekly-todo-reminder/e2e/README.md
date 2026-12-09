# E2E 用例集说明 — weekly-todo-reminder

> 依据 `openspec/changes/weekly-todo-reminder/tasks.md` T9.3：只产出 E2E 用例清单与人工验证清单，**不生成 Playwright 脚本、不新增 E2E 执行任务**。
> 被测产品：周报便签（单机 Electron 桌面应用，仓库 `weekly-report-notes`）。
> 创建/更新时间：2026-12-09。

## 文件

| 文件 | 用途 |
| --- | --- |
| `e2e-cases.md` | 16 条 E2E 用例清单（字段规范见下） |
| `manual-validation.md` | 提醒/托盘/自启/安装相关的精简人工核验步骤（详细清单见 `../test-cases/weekly-report-notes/manual-validation.md`） |

## 字段规范

每条用例至少包含：ID、用例名称、所属产品、所属模块、用例等级、用例类型、前提条件、用例步骤、预期结果、关联需求、自动化覆盖、是否 UI 用例、是否冒烟用例、创建/更新时间。

## 执行边界

- 应用为本地进程，E2E 依赖真实 Electron 运行时；本轮不提供自动化脚本。
- 涉及系统通知、托盘、开机自启、休眠恢复的用例必须在目标 Windows 机器人工执行。
- 自动化覆盖列标记为“否”的用例，后续可按需补充 Playwright/Electron 驱动脚本；本轮不新增执行任务。
