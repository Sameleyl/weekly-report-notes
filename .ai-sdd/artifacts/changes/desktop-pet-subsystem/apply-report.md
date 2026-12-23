# Apply Report — desktop-pet-subsystem

- 档位：Full ｜ design-mode：direct
- 实施仓库：`weekly-report-notes`（fullstack 单仓）
- 日期：2026-12-23
- workspace-backup: skipped_by_user

## 变更摘要

1. 主进程新增宠物子系统：`PetStateStore`（单一新 key `pet_subsystem_state` + 一次性迁移）、`PetPhysics`、`PetPackCatalog`、`PetWindowController`、`PetWindowManager`、`PetStateMachine`/`PetBubblePolicy`/`PetDirector`。
2. 共享契约更新：新增宠物/气泡/清单/意图/宠物包类型与 IPC 通道（`pet:*`、`settings:setPetPack`、`settings:setPetBubbleMode`），移除 `widget:setForm`、`widget:form-changed`、`reminder:get`、`reminder:open` 与 `WidgetForm`/`PET_FORM_SIZE`。
3. 组合根装配：导演通过端口复用 `TodoRepository.listAll('open')`/`listOpenBefore` 与 `TodoService.setStatus`；提醒回调改为系统通知 + 导演气泡；快捷键改为显隐宠物；托盘新增「显示桌面宠物」并移除提醒小窗入口。
4. 旧链路清理：桌面卡片控制器收敛为卡片语义；删除旧 `PetView/PetMascot/petView` 与 `ReminderWindow` 全链路；`WidgetRoot` 仅渲染卡片；`WidgetApp` 移除「收起为浮标」。
5. 渲染层：新增 `pet.html/pet.ts` 与 `PetApp/PetStage/PetBubble/PetChecklist/PetContextMenu`、`petPackLoader`、内置 `default-fish` manifest；设置页新增「桌面宠物」组；新增关于页 `/about` 与侧边栏入口。

## Review 入口

- 主业务流程：`src/main/pet/director/PetDirector.ts`、`src/main/pet/PetWindowManager.ts`、`src/main/index.ts`
- 接口入口：`src/main/ipc/channels/pet.ts`、`src/main/ipc/channels/settings.ts`、`src/main/ipc/validate.ts`
- 页面入口：`src/renderer/pet/PetApp.vue`、`src/renderer/pages/SettingsPage.vue`、`src/renderer/pages/AboutPage.vue`
- 契约真源：`openspec/changes/desktop-pet-subsystem/contracts.md`

## 人工配置与假设

- 人工动作：见 `human-config-checklist.md`（关于页文案/素材确认、默认尺寸窗口形态确认、真实桌面人工验证）。
- 编码假设：见 `coding-assumptions.md`。
- 评审记录/偏差/待确认项：见 `review-notes.md`。
- 证据核对：`reports/weekly-report-notes/dsh-pet-evidence.md`（Phase 0.1 已完成）。

## Review 与修复门禁结果

| 门禁 | 结论 | 证据 | 修复动作 | 复检 |
|---|---|---|---|---|
| OUTBOUND 外部协议 | not-applicable | tasks.md 无 OUTBOUND 任务；单机 Electron 内部 IPC | — | 通过 |
| INBOUND 入站协议 | not-applicable | tasks.md 无 INBOUND 任务 | — | 通过 |

## 验证结果

| 命令 | 退出码 | 结果 |
|---|---|---|
| `npm run typecheck` | 0 | 通过 |
| `npm test` | 0 | 16 文件 / 128 用例通过 |
| `npm run build` | 0 | 产物含 `pet.html`、`pet-packs/default-fish/manifest.json` 与 5 段 webm 素材（约 2.1MB），无 `reminder.html` |

## 测试资产

- 单测用例清单：`test-cases/weekly-report-notes/unit-cases.md`
- 人工验证清单：`test-cases/weekly-report-notes/manual-validation.md`
- 单测报告：`reports/weekly-report-notes/unit-test-report.md`
- E2E 用例清单：`e2e/e2e-cases.md`

## 未完成 / 阻塞

- Phase 0.1 已基于用户手动下载的 `dsh-pet-main` 快照完成（物理参数、尺寸/命中区、动画映射、5 段 webm 素材回填；证据见 `reports/weekly-report-notes/dsh-pet-evidence.md`）。
- Phase 10.1 关于页署名/素材许可需人工确认，保持 `- [ ]`（文案已按 LICENSE MIT + 素材 CC BY-NC-SA 4.0 更新）。
- 真实桌面交互项需按人工验证清单在 Windows 桌面确认。
