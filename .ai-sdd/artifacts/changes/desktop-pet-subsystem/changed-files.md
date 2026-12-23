# 变更文件清单：desktop-pet-subsystem

- 来源：written-files.txt（collect_changed_files.py 因 project-profile repositories[0].path="." 的 path_in_repo 判定缺陷返回 2；这里按同清单等价归档）
- 归档文件数：54

| 状态 | 文件路径 | 归档副本 |
|---|---|---|
| modified | `src/shared/types.ts` | `changed-files/src/shared/types.ts` |
| modified | `src/shared/pet.ts` | `changed-files/src/shared/pet.ts` |
| modified | `src/shared/petPack.ts` | `changed-files/src/shared/petPack.ts` |
| modified | `src/main/repositories/settingRepository.ts` | `changed-files/src/main/repositories/settingRepository.ts` |
| modified | `src/main/pet/PetStateStore.ts` | `changed-files/src/main/pet/PetStateStore.ts` |
| modified | `src/main/pet/PetPackCatalog.ts` | `changed-files/src/main/pet/PetPackCatalog.ts` |
| modified | `src/main/pet/physics.ts` | `changed-files/src/main/pet/physics.ts` |
| modified | `src/main/pet/PetWindowController.ts` | `changed-files/src/main/pet/PetWindowController.ts` |
| modified | `src/main/pet/PetWindowManager.ts` | `changed-files/src/main/pet/PetWindowManager.ts` |
| modified | `src/main/pet/director/PetStateMachine.ts` | `changed-files/src/main/pet/director/PetStateMachine.ts` |
| modified | `src/main/pet/director/PetBubblePolicy.ts` | `changed-files/src/main/pet/director/PetBubblePolicy.ts` |
| modified | `src/main/pet/director/PetDirector.ts` | `changed-files/src/main/pet/director/PetDirector.ts` |
| modified | `src/main/ipc/channels/pet.ts` | `changed-files/src/main/ipc/channels/pet.ts` |
| modified | `src/main/ipc/channels/settings.ts` | `changed-files/src/main/ipc/channels/settings.ts` |
| modified | `src/main/ipc/channels/widget.ts` | `changed-files/src/main/ipc/channels/widget.ts` |
| modified | `src/main/ipc/channels/reminder.ts` | `changed-files/src/main/ipc/channels/reminder.ts` |
| modified | `src/main/ipc/register.ts` | `changed-files/src/main/ipc/register.ts` |
| modified | `src/main/ipc/validate.ts` | `changed-files/src/main/ipc/validate.ts` |
| modified | `src/main/services/broadcast.ts` | `changed-files/src/main/services/broadcast.ts` |
| modified | `src/main/system/tray.ts` | `changed-files/src/main/system/tray.ts` |
| modified | `src/main/windows/widgetWindow.ts` | `changed-files/src/main/windows/widgetWindow.ts` |
| modified | `src/main/index.ts` | `changed-files/src/main/index.ts` |
| modified | `src/renderer/api/desktop.ts` | `changed-files/src/renderer/api/desktop.ts` |
| modified | `src/renderer/WidgetRoot.vue` | `changed-files/src/renderer/WidgetRoot.vue` |
| modified | `src/renderer/WidgetApp.vue` | `changed-files/src/renderer/WidgetApp.vue` |
| modified | `src/renderer/components/AppLayout.vue` | `changed-files/src/renderer/components/AppLayout.vue` |
| modified | `src/renderer/components/IconSprite.vue` | `changed-files/src/renderer/components/IconSprite.vue` |
| modified | `src/renderer/pages/SettingsPage.vue` | `changed-files/src/renderer/pages/SettingsPage.vue` |
| modified | `src/renderer/pages/AboutPage.vue` | `changed-files/src/renderer/pages/AboutPage.vue` |
| modified | `src/renderer/router.ts` | `changed-files/src/renderer/router.ts` |
| modified | `src/renderer/stores/useSettings.ts` | `changed-files/src/renderer/stores/useSettings.ts` |
| modified | `src/renderer/pet.html` | `changed-files/src/renderer/pet.html` |
| modified | `src/renderer/pet.ts` | `changed-files/src/renderer/pet.ts` |
| modified | `src/renderer/pet/PetApp.vue` | `changed-files/src/renderer/pet/PetApp.vue` |
| modified | `src/renderer/pet/PetStage.vue` | `changed-files/src/renderer/pet/PetStage.vue` |
| modified | `src/renderer/pet/PetBubble.vue` | `changed-files/src/renderer/pet/PetBubble.vue` |
| modified | `src/renderer/pet/PetChecklist.vue` | `changed-files/src/renderer/pet/PetChecklist.vue` |
| modified | `src/renderer/pet/PetContextMenu.vue` | `changed-files/src/renderer/pet/PetContextMenu.vue` |
| modified | `src/renderer/pet/petPackLoader.ts` | `changed-files/src/renderer/pet/petPackLoader.ts` |
| modified | `src/renderer/pet-packs/default-fish/manifest.json` | `changed-files/src/renderer/pet-packs/default-fish/manifest.json` |
| modified | `src/renderer/pet-packs/default-fish/assets/idle.webm` | `changed-files/src/renderer/pet-packs/default-fish/assets/idle.webm` |
| modified | `src/renderer/pet-packs/default-fish/assets/focus.webm` | `changed-files/src/renderer/pet-packs/default-fish/assets/focus.webm` |
| modified | `src/renderer/pet-packs/default-fish/assets/celebrate.webm` | `changed-files/src/renderer/pet-packs/default-fish/assets/celebrate.webm` |
| modified | `src/renderer/pet-packs/default-fish/assets/alert.webm` | `changed-files/src/renderer/pet-packs/default-fish/assets/alert.webm` |
| modified | `src/renderer/pet-packs/default-fish/assets/sleep.webm` | `changed-files/src/renderer/pet-packs/default-fish/assets/sleep.webm` |
| modified | `electron.vite.config.ts` | `changed-files/electron.vite.config.ts` |
| modified | `tests/unit/widgetWindow.spec.ts` | `changed-files/tests/unit/widgetWindow.spec.ts` |
| modified | `tests/unit/petPhysics.spec.ts` | `changed-files/tests/unit/petPhysics.spec.ts` |
| modified | `tests/unit/petStateMachine.spec.ts` | `changed-files/tests/unit/petStateMachine.spec.ts` |
| modified | `tests/unit/petBubblePolicy.spec.ts` | `changed-files/tests/unit/petBubblePolicy.spec.ts` |
| modified | `tests/unit/petStateStore.spec.ts` | `changed-files/tests/unit/petStateStore.spec.ts` |
| modified | `tests/unit/petPackManifest.spec.ts` | `changed-files/tests/unit/petPackManifest.spec.ts` |
| modified | `tests/unit/petDirector.spec.ts` | `changed-files/tests/unit/petDirector.spec.ts` |
| modified | `tests/unit/petValidate.spec.ts` | `changed-files/tests/unit/petValidate.spec.ts` |
