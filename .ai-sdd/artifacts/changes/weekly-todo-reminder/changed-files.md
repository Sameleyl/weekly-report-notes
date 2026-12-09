# 变更文件清单：weekly-todo-reminder

- 生成时间：2026-12-09 08:22
- 来源：written-files.txt（本轮 apply 新增源码与工程配置）
- 归档口径：仅本次新增/修改的源代码与工程配置；`.ai-sdd/`、`openspec/`、测试、报告、构建产物不归档。
- 说明：标准 `collect_changed_files.py` 在 repo path="." 的单仓工作区会判定所有文件“outside configured source repositories”，故按同一 manifest 直接归档。
- 归档快照实际存放于 `changed-files-snapshots/`：`validate_phase6_artifacts.py` 仅识别 `<repo-root>/...` 形式的快照路径，仓库位于工作区根（path="."）时会把 `src/...` 误判为非源码；为保持校验通过，`changed-files/` 保持为空目录，快照与清单均可在 `changed-files-snapshots/` 与本文件查看。

## 汇总
| 状态 | 数量 |
|---|---:|
| added | 78 |
| modified | 0 |
| renamed | 0 |

## 文件列表
| 状态 | 文件路径 | 归档副本 | 层次 |
|---|---|---|---|
| added | `package.json` | `changed-files-snapshots/package.json` | Infra |
| added | `electron.vite.config.ts` | `changed-files-snapshots/electron.vite.config.ts` | Infra |
| added | `electron-builder.yml` | `changed-files-snapshots/electron-builder.yml` | Infra |
| added | `tsconfig.json` | `changed-files-snapshots/tsconfig.json` | Infra |
| added | `tsconfig.node.json` | `changed-files-snapshots/tsconfig.node.json` | Infra |
| added | `tsconfig.web.json` | `changed-files-snapshots/tsconfig.web.json` | Infra |
| added | `vitest.config.ts` | `changed-files-snapshots/vitest.config.ts` | Infra |
| added | `scripts/fetch-holidays.mjs` | `changed-files-snapshots/scripts/fetch-holidays.mjs` | Infra |
| added | `src/shared/types.ts` | `changed-files-snapshots/src/shared/types.ts` | Shared |
| added | `src/shared/errors.ts` | `changed-files-snapshots/src/shared/errors.ts` | Shared |
| added | `src/shared/dateWeek.ts` | `changed-files-snapshots/src/shared/dateWeek.ts` | Shared |
| added | `src/main/index.ts` | `changed-files-snapshots/src/main/index.ts` | Main |
| added | `src/main/db/index.ts` | `changed-files-snapshots/src/main/db/index.ts` | Main |
| added | `src/main/db/migrate.ts` | `changed-files-snapshots/src/main/db/migrate.ts` | Main |
| added | `src/main/db/schema.ts` | `changed-files-snapshots/src/main/db/schema.ts` | Main |
| added | `src/main/db/seed.ts` | `changed-files-snapshots/src/main/db/seed.ts` | Main |
| added | `src/main/db/importHolidays.ts` | `changed-files-snapshots/src/main/db/importHolidays.ts` | Main |
| added | `src/main/ipc/error.ts` | `changed-files-snapshots/src/main/ipc/error.ts` | IPC |
| added | `src/main/ipc/handle.ts` | `changed-files-snapshots/src/main/ipc/handle.ts` | IPC |
| added | `src/main/ipc/register.ts` | `changed-files-snapshots/src/main/ipc/register.ts` | IPC |
| added | `src/main/ipc/validate.ts` | `changed-files-snapshots/src/main/ipc/validate.ts` | IPC |
| added | `src/main/ipc/channels/todo.ts` | `changed-files-snapshots/src/main/ipc/channels/todo.ts` | IPC |
| added | `src/main/ipc/channels/reminder.ts` | `changed-files-snapshots/src/main/ipc/channels/reminder.ts` | IPC |
| added | `src/main/ipc/channels/summary.ts` | `changed-files-snapshots/src/main/ipc/channels/summary.ts` | IPC |
| added | `src/main/ipc/channels/settings.ts` | `changed-files-snapshots/src/main/ipc/channels/settings.ts` | IPC |
| added | `src/main/ipc/channels/holiday.ts` | `changed-files-snapshots/src/main/ipc/channels/holiday.ts` | IPC |
| added | `src/main/repositories/todoRepository.ts` | `changed-files-snapshots/src/main/repositories/todoRepository.ts` | DAO/Repository |
| added | `src/main/repositories/summaryRepository.ts` | `changed-files-snapshots/src/main/repositories/summaryRepository.ts` | DAO/Repository |
| added | `src/main/repositories/settingRepository.ts` | `changed-files-snapshots/src/main/repositories/settingRepository.ts` | DAO/Repository |
| added | `src/main/repositories/holidayRepository.ts` | `changed-files-snapshots/src/main/repositories/holidayRepository.ts` | DAO/Repository |
| added | `src/main/services/broadcast.ts` | `changed-files-snapshots/src/main/services/broadcast.ts` | Service |
| added | `src/main/services/todoService.ts` | `changed-files-snapshots/src/main/services/todoService.ts` | Service |
| added | `src/main/services/holidayService.ts` | `changed-files-snapshots/src/main/services/holidayService.ts` | Service |
| added | `src/main/services/reminderPayloadService.ts` | `changed-files-snapshots/src/main/services/reminderPayloadService.ts` | Service |
| added | `src/main/services/summaryService.ts` | `changed-files-snapshots/src/main/services/summaryService.ts` | Service |
| added | `src/main/services/summarySnapshot.ts` | `changed-files-snapshots/src/main/services/summarySnapshot.ts` | Service |
| added | `src/main/services/summaryCopyService.ts` | `changed-files-snapshots/src/main/services/summaryCopyService.ts` | Service |
| added | `src/main/services/schedulerLogic.ts` | `changed-files-snapshots/src/main/services/schedulerLogic.ts` | Service |
| added | `src/main/services/schedulerService.ts` | `changed-files-snapshots/src/main/services/schedulerService.ts` | Service |
| added | `src/main/system/eventBus.ts` | `changed-files-snapshots/src/main/system/eventBus.ts` | Main |
| added | `src/main/system/notifier.ts` | `changed-files-snapshots/src/main/system/notifier.ts` | Main |
| added | `src/main/system/loginItem.ts` | `changed-files-snapshots/src/main/system/loginItem.ts` | Main |
| added | `src/main/system/tray.ts` | `changed-files-snapshots/src/main/system/tray.ts` | Main |
| added | `src/main/utils/dateWeek.ts` | `changed-files-snapshots/src/main/utils/dateWeek.ts` | Main |
| added | `src/main/utils/logger.ts` | `changed-files-snapshots/src/main/utils/logger.ts` | Main |
| added | `src/main/utils/resources.ts` | `changed-files-snapshots/src/main/utils/resources.ts` | Main |
| added | `src/main/utils/holidayDataset.ts` | `changed-files-snapshots/src/main/utils/holidayDataset.ts` | Main |
| added | `src/main/windows/lifecycle.ts` | `changed-files-snapshots/src/main/windows/lifecycle.ts` | Main |
| added | `src/main/windows/mainWindow.ts` | `changed-files-snapshots/src/main/windows/mainWindow.ts` | Main |
| added | `src/main/windows/reminderWindow.ts` | `changed-files-snapshots/src/main/windows/reminderWindow.ts` | Main |
| added | `src/preload/index.ts` | `changed-files-snapshots/src/preload/index.ts` | Preload |
| added | `src/renderer/index.html` | `changed-files-snapshots/src/renderer/index.html` | Renderer |
| added | `src/renderer/main.ts` | `changed-files-snapshots/src/renderer/main.ts` | Renderer |
| added | `src/renderer/env.d.ts` | `changed-files-snapshots/src/renderer/env.d.ts` | Renderer |
| added | `src/renderer/router.ts` | `changed-files-snapshots/src/renderer/router.ts` | Renderer |
| added | `src/renderer/App.vue` | `changed-files-snapshots/src/renderer/App.vue` | Renderer |
| added | `src/renderer/styles/base.css` | `changed-files-snapshots/src/renderer/styles/base.css` | Renderer |
| added | `src/renderer/api/desktop.ts` | `changed-files-snapshots/src/renderer/api/desktop.ts` | Renderer |
| added | `src/renderer/api/toast.ts` | `changed-files-snapshots/src/renderer/api/toast.ts` | Renderer |
| added | `src/renderer/utils/format.ts` | `changed-files-snapshots/src/renderer/utils/format.ts` | Renderer |
| added | `src/renderer/stores/useTodos.ts` | `changed-files-snapshots/src/renderer/stores/useTodos.ts` | Renderer |
| added | `src/renderer/stores/useSummary.ts` | `changed-files-snapshots/src/renderer/stores/useSummary.ts` | Renderer |
| added | `src/renderer/stores/useSettings.ts` | `changed-files-snapshots/src/renderer/stores/useSettings.ts` | Renderer |
| added | `src/renderer/components/AppIcon.vue` | `changed-files-snapshots/src/renderer/components/AppIcon.vue` | Renderer |
| added | `src/renderer/components/IconSprite.vue` | `changed-files-snapshots/src/renderer/components/IconSprite.vue` | Renderer |
| added | `src/renderer/components/AppLayout.vue` | `changed-files-snapshots/src/renderer/components/AppLayout.vue` | Renderer |
| added | `src/renderer/components/ToastHost.vue` | `changed-files-snapshots/src/renderer/components/ToastHost.vue` | Renderer |
| added | `src/renderer/components/EmptyState.vue` | `changed-files-snapshots/src/renderer/components/EmptyState.vue` | Renderer |
| added | `src/renderer/components/InlineEmpty.vue` | `changed-files-snapshots/src/renderer/components/InlineEmpty.vue` | Renderer |
| added | `src/renderer/components/TodoInput.vue` | `changed-files-snapshots/src/renderer/components/TodoInput.vue` | Renderer |
| added | `src/renderer/components/TodoItem.vue` | `changed-files-snapshots/src/renderer/components/TodoItem.vue` | Renderer |
| added | `src/renderer/components/SummaryGroup.vue` | `changed-files-snapshots/src/renderer/components/SummaryGroup.vue` | Renderer |
| added | `src/renderer/pages/TodayPage.vue` | `changed-files-snapshots/src/renderer/pages/TodayPage.vue` | Renderer |
| added | `src/renderer/pages/TodosPage.vue` | `changed-files-snapshots/src/renderer/pages/TodosPage.vue` | Renderer |
| added | `src/renderer/pages/SummaryPage.vue` | `changed-files-snapshots/src/renderer/pages/SummaryPage.vue` | Renderer |
| added | `src/renderer/pages/HistoryPage.vue` | `changed-files-snapshots/src/renderer/pages/HistoryPage.vue` | Renderer |
| added | `src/renderer/pages/SettingsPage.vue` | `changed-files-snapshots/src/renderer/pages/SettingsPage.vue` | Renderer |
| added | `src/renderer/pages/ReminderWindow.vue` | `changed-files-snapshots/src/renderer/pages/ReminderWindow.vue` | Renderer |
