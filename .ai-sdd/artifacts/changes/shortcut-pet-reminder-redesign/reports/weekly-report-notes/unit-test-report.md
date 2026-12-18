# 测试报告 — shortcut-pet-reminder-redesign（weekly-report-notes）

> 执行日期：2026-12-18
> 执行范围：前端渲染层任务 T18–T23 及前端可完成的测试/验证任务 T30–T33
> 仓库：`weekly-report-notes`（`./`，Electron + Vue 3 + TypeScript）
> 环境：Windows / Node（本机已安装依赖）

## 1. 执行命令与结果汇总

| 序号 | 命令 | 结果 | 摘要 |
| --- | --- | --- | --- |
| 1 | `npm test` | 通过 | 10 个测试文件全部通过，95 个测试用例全部通过，0 失败 |
| 2 | `npm run typecheck` | 通过 | `vue-tsc --noEmit -p tsconfig.web.json` 与 `tsc --noEmit -p tsconfig.node.json` 均无错误 |
| 3 | `npm run build` | 通过 | `electron-vite build` 完成 main/preload/renderer 三端构建，无错误 |
| 4 | `npm run build:win` | 通过（离线） | 在 `electron-builder.yml` 增加 `electronDist: node_modules/electron/dist` 后复用本地 Electron 运行时打包成功；产物 `dist/周报便签-Setup-0.1.2.exe`（131,929,913 bytes，2026-12-18 10:14）与 `dist/win-unpacked/周报便签.exe`；从 exe 与 Setup exe 提取关联图标均为手写体 todo 图标（见 `exe-icon-check.png`、`setup-icon-check.png`） |
| 5 | `npm run build:icon` | 未重跑（核对结果通过） | 核对 `resources/icon.ico`：ICO 含 7 个尺寸（16/24/32/48/64/128/256），与 T25 产物一致 |

## 2. 单元测试明细（`npm test`）

```text
 RUN  v5.1.2 D:/utils/周报便签

 ✓ tests/unit/dateWeek.spec.ts (5 tests)
 ✓ tests/unit/todoService.spec.ts (7 tests)
 ✓ tests/unit/holidayService.spec.ts (4 tests)
 ✓ tests/unit/widgetShortcut.spec.ts (10 tests)
 ✓ tests/unit/summaryService.spec.ts (5 tests)
 ✓ tests/unit/schedulerTick.spec.ts (13 tests)
 ✓ tests/unit/widgetWindow.spec.ts (18 tests)
 ✓ tests/unit/reminderRule.spec.ts (24 tests)
 ✓ tests/unit/petView.spec.ts (6 tests)
 ✓ tests/unit/summarySnapshot.spec.ts (3 tests)

 Test Files  10 passed (10)
      Tests  95 passed (95)
   Duration  2.82s
```

本次新增/补充：

- `tests/unit/petView.spec.ts`：保留既有 `hasOpenTodos` 与 `createPetPointerTracker` 用例，新增 `resolvePetVisual` active/idle 两条用例；当前 6 个用例全部通过。
- 其余既有单测（调度、规则校验、窗口、快捷键、迁移/仓储、节假日）全部回归通过。

失败原因与修复：无失败用例。

## 3. 类型检查明细（`npm run typecheck`）

```text
> weekly-report-notes@0.1.2 typecheck
> vue-tsc --noEmit -p tsconfig.web.json && tsc --noEmit -p tsconfig.node.json
```

退出码 0，无类型错误。

## 4. 构建结果（`npm run build`）

```text
> weekly-report-notes@0.1.2 build
> electron-vite build

out/main/index.js       87.49 kB  built in 1.14s
out/preload/index.js     1.61 kB  built in 35ms
out/renderer/...         built in 1.76s（index/reminder/widget 页面与 assets）
```

退出码 0，构建通过。

## 5. 静态与资源核对证据

| 检查项 | 命令/方式 | 结果 |
| --- | --- | --- |
| ICO 尺寸条目 | `node -e` 读取 `resources/icon.ico` 目录 | `ico-count=7`；尺寸 `16x16,24x24,32x32,48x48,64x64,128x128,256x256` |
| 本次变更渲染层硬编码色值/外链 | 对 `PetView.vue`、`api/desktop.ts`、`SettingsPage.vue`、`useSettings.ts`、`PetMascot.vue`、`ReminderRuleEditor.vue`、`ReminderRulesSection.vue` grep `#hex / rgb( / http(s)://` | 无匹配（全部使用 `base.css` CSS 变量令牌） |
| 宠物素材外链/字体 | 对 `PetMascot.vue` grep `http(s):// / @import / url(` | 仅内联 SVG 的 `xmlns="http://www.w3.org/2000/svg"` 命名空间，无外部资源/网络请求 |
| 许可文件 | 检查 `resources/ASSETS-LICENSE.md` | 存在；含自绘原创、UNLICENSED 自有许可、无第三方 IP、本地打包零网络声明 |

## 6. 未执行项与人工待验证项

| 项 | 原因 | 人工验证建议 |
| --- | --- | --- |
| `npm run build:win`（NSIS 安装包） | ✅ 已通过（离线复用本地 Electron 运行时） | 安装包/快捷方式/开始菜单图标的实际安装展示仍建议按 `manual-validation.md` §8 人工核对 |
| 全局快捷键真实注册/冲突 | 依赖 Windows 桌面会话与系统热键占用 | 按人工清单 §1（MV-SH-01 至 MV-SH-08）验证 |
| 窗口置顶层级/焦点/任务栏/Win+D | 依赖 Windows 窗口管理器 | 按人工清单 §2–§3（MV-SH-09 至 MV-PET-05）验证 |
| 宠物视觉、互动、DPI 缩放 | 需肉眼观察 | 按人工清单 §4、§5、§8（MV-PET-06 至 MV-PET-12、MV-ICON-04 至 MV-ICON-07）验证 |
| 系统时间调度与系统通知 | 需调整系统时间/等待真实时点 | 按人工清单 §7（MV-RM-12 至 MV-RM-18）验证 |
| 断网零网络运行 | 需真实断网环境观察 | 按人工清单 §9（MV-OFF-01 至 MV-OFF-03）验证 |
| PU-1~PU-5 待确认项 | 需产品/需求提出者确认 | 见 T33 人工验收记录 `manual-acceptance-notes.md` |

## 7. 真机隔离冒烟（自动化）

- 环境：Windows 桌面会话；使用 `--user-data-dir` 指向隔离临时目录，启动本次打包产物 `dist/win-unpacked/周报便签.exe --autostart`，不干扰用户正在运行的实例。
- 证据：`runtime-check.json`。
- 结果：
  - 初始宠物态：可见、`topmost=True`（WS_EX_TOPMOST）、窗口 `56x56`、`fg=False`（不抢焦点）。
  - 写入测试快捷键 `CommandOrControl+Alt+F9` 后模拟按下：窗口展开为 `321x460`、`topmost=True`、`fg=True`（置顶并聚焦到最前）。
  - 再次按下：收起回宠物 `56x56`、`topmost=True`、`fg=False`。
- 结论：需求 2（快捷键展开置顶聚焦/再按收起）与需求 3（宠物恒置顶、不抢焦点）在真实 Windows 窗口层得到验证；需求 5 的 exe/安装包图标通过提取图片核对为 todo 手写体图标。

- UI 端到端（CDP 隔离实例，`ui-runtime-check.json`）：设置页渲染与默认规则；快捷键录制 `Ctrl+Alt+W` → `Ctrl+Alt+F9` 成功且错误提示消失；恢复默认因与运行中实例冲突失败并保留旧键；新增规则「周六 09:00–18:00 / 10:00」成功持久化并渲染，删除后恢复默认 2 条；宠物页 `.pet-mascot-svg` 与状态点正常渲染（`pet-screen.png`、`settings-rules-screen.png`）。

> 结论：所有可自动运行的单元测试、类型检查、生产构建、离线打包、隔离真机冒烟与 UI 端到端均已通过；视觉美术认可（PU-2）、多档 DPI 观感（PU-3）、全屏独占表现（PU-1）、系统通知与断网实测仍待人工按清单完成，不伪造结果。
