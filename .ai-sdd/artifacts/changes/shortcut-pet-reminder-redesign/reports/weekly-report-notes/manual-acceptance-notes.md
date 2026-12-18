# 人工验收记录 — shortcut-pet-reminder-redesign（weekly-report-notes）

> 记录日期：2026-12-18
> 记录范围：前端可完成的静态核对 + 需人工/需求提出者确认的待确认项（PU-1~PU-5）
> 说明：本文件不伪造真机人工观察结果。系统窗口层级、系统通知、DPI 观感与视觉美术认可需人工按 `test-cases/weekly-report-notes/manual-validation.md` 执行并在此补充观察结论/截图/命令输出。

## 1. 前端可完成的静态核对（已执行）

| 检查项 | 方法/命令 | 观察结论 | 证据 |
| --- | --- | --- | --- |
| 零网络静态核对（宠物/图标素材） | grep `PetMascot.vue` 的 `http(s)://` / `@import` / `url(` | 仅内联 SVG 命名空间 `http://www.w3.org/2000/svg`，无外部图片/字体/网络请求；`PetMascot.vue` 为纯内联 SVG + scoped CSS | 文件：`src/renderer/components/PetMascot.vue` |
| 本次渲染层无硬编码色值 | 对本次变更前端文件 grep `#hex` / `rgb(` / `http(s)://` | 无匹配；全部引用 `src/renderer/styles/base.css` 的 CSS 变量令牌 | 文件：`PetView.vue`、`api/desktop.ts`、`SettingsPage.vue`、`useSettings.ts`、`PetMascot.vue`、`ReminderRuleEditor.vue`、`ReminderRulesSection.vue` |
| 素材许可文件 | 检查 `resources/ASSETS-LICENSE.md` | 存在；记录 `icon.svg`/`icon-small.svg`/`icon.ico`/`PetMascot.vue` 内联 SVG 为自绘原创、随项目 UNLICENSED 自有资产可分发、未使用奶龙/DeepSeek 二创等第三方 IP、本地打包零网络 | 文件：`resources/ASSETS-LICENSE.md` |
| ICO 多尺寸 | 读取 `resources/icon.ico` 头部目录 | 含 7 个尺寸：16/24/32/48/64/128/256 | 命令输出见 `unit-test-report.md` §5 |
| 规则空时点保存与提示 | 代码核对 + 单测 | `validateReminderRuleInput` 允许空 `fireTimes`；列表空时点显示“未设置提醒时点，该规则不会触发提醒”；编辑器空时点提示“保存后该规则不会触发提醒，可稍后编辑补充”；`schedulerTick.spec.ts` 覆盖空 `fireTimes` 不触发 | `src/shared/reminderRule.ts`、`ReminderRulesSection.vue`、`ReminderRuleEditor.vue`、`tests/unit/schedulerTick.spec.ts` |
| 规则删除二次确认 | 代码核对 | 删除前调用 `window.confirm('确定删除该待办提醒规则？')`，取消不删除 | `src/renderer/components/ReminderRulesSection.vue` |
| 宠物恒置顶与不抢焦点（代码层） | 代码核对 + 单测 | 宠物创建/切回/恢复/显示路径调用 `setAlwaysOnTop(true, 'screen-saver')` 且 `showInactive()`；`widgetWindow.spec.ts` 断言通过 | `src/main/windows/widgetWindow.ts`、`tests/unit/widgetWindow.spec.ts` |
| 离线运行（运行期） | CDP `Network.requestWillBeSent` 记录真实运行请求（主窗口 + 宠物页 + 设置页交互） | 共 5 条请求，全部为 `file://` 本地资源或内联 `data:` SVG；`externalHttpRequests=[]`，运行期零网络 | `reports/weekly-report-notes/network-runtime-check.json` |

## 1.1 自动化真机冒烟（2026-12-18，隔离用户目录）

| 检查项 | 方法/命令 | 观察结论 | 证据 |
| --- | --- | --- | --- |
| 宠物初始恒置顶/不抢焦点 | 打包产物 `--autostart --user-data-dir=<temp>` + Win32 `GetWindowLong(GWL_EXSTYLE)` / `GetWindowRect` / `GetForegroundWindow` | 宠物窗可见、`topmost=True`、rect `56x56`、`fg=False` | `reports/weekly-report-notes/runtime-check.json` |
| 快捷键展开置顶聚焦 | 隔离库写入 `CommandOrControl+Alt+F9`，`keybd_event` 模拟按下 | 展开为 `321x460`、`topmost=True`、`fg=True` | 同上 |
| 再按收起回宠物 | 再次 `keybd_event` | `56x56`、`topmost=True`、`fg=False` | 同上 |
| exe 图标嵌入 | `ExtractAssociatedIcon` 提取 `dist/win-unpacked/周报便签.exe` 与 `dist/周报便签-Setup-0.1.2.exe` | 均为白底黑字手写体 `todo` + 右下灰点图标 | `reports/weekly-report-notes/exe-icon-check.png`、`setup-icon-check.png` |
| 离线打包 | `npm run build:win`（`electronDist` 复用本地 Electron） | 通过，产物 `dist/周报便签-Setup-0.1.2.exe`（131,929,913 bytes） | `reports/weekly-report-notes/unit-test-report.md` |

## 1.2 UI 运行时端到端（2026-12-18，CDP 隔离实例）

| 检查项 | 方法 | 观察结论 | 证据 |
| --- | --- | --- | --- |
| 设置页渲染 | 隔离实例打开 `#/settings` 读取 DOM | 含「待办提醒规则」「唤出快捷键」；默认规则 2 条（11:30 / 16:30）；默认快捷键 `Ctrl + Alt + W` | `reports/weekly-report-notes/ui-runtime-check.json`、`settings-screen.png` |
| 快捷键录制保存（UI→IPC→globalShortcut→DB） | 点击「修改」并派发 `Ctrl+Alt+F9` 键盘事件 | 标签由 `Ctrl + Alt + W` 变为 `Ctrl + Alt + F9`，注册失败提示消失 | 同上 |
| 注册失败保留旧键 | 点击「恢复默认」触发与占用的 `Ctrl+Alt+W` 冲突 | 显示“快捷键注册失败（可能被其他程序占用），请重新录制或恢复默认”，标签仍为 `Ctrl + Alt + F9` | 同上 |
| 新增提醒规则 | 编辑器选周六、09:00–18:00、时点 10:00 保存 | 列表新增「周一、周二、周三、周四、周五、周六 09:00–18:00 已启用 10:00」，共 3 条，编辑器关闭 | `ui-runtime-check.json`、`settings-rules-screen.png` |
| 删除提醒规则 | 点击新增规则删除按钮并确认 | 规则回到默认 2 条，新增项被移除 | `ui-runtime-check.json` |
| 宠物浮标渲染 | 读取 `widget.html` DOM | `.pet-mascot-svg` / `.mascot-todo` / `.mascot-status-dot` 均存在，aria-label 正确 | `pet-screen.png`（白底便签小精灵 + todo + 状态点） |
| 运行期零网络 | CDP Network 记录主窗口/宠物页/设置页交互期间全部请求 | 5 条请求全为 `file://` 本地资源与 `data:` 内联 SVG，无任何 `http(s)` 外链 | `network-runtime-check.json` |

## 2. PU-1 ~ PU-5 状态记录

| # | 待确认项 | 状态 | 当前证据/实现结论 | 后续动作 |
| --- | --- | --- | --- | --- |
| PU-1 | Windows 全屏独占应用与 `screen-saver` 置顶表现 | ⏳ 待用户确认 | 代码与单测确认宠物路径使用 `setAlwaysOnTop(true, 'screen-saver')` 且不抢焦点；全屏独占（全屏游戏/演示模式）无法静态验证 | 人工按 MV-PET-01~05 在真机验证；若必须覆盖全屏独占需另行评估 Win32 置顶钩子（风险高，不在本次范围） |
| PU-2 | 新品牌 logo 与宠物造型美术/文案认可 | ⏳ 待用户确认 | 已交付 `resources/icon.svg`、`resources/icon-small.svg`、`resources/icon.ico`、`PetMascot.vue`（自绘原创、未使用第三方 IP）；视觉主观认可需需求提出者审阅 | 需求提出者审阅渲染截图或运行应用确认；不通过则按反馈调整矢量路径（不改接口/数据结构） |
| PU-3 | 125%/150%/200% DPI 显示观感 | ⏳ 待用户确认 | 宠物为内联矢量 SVG（viewBox 56×56，56px 窗口内完整绘制），图标为矢量源 + 7 尺寸 ICO；真机 DPI 观感需人工逐档核验 | 人工按 MV-ICON-04~07 逐档验证 |
| PU-4 | 规则空时点数组是否允许长期保存 | ✅ 接受（按 spec/design 实现，待需求提出者复核） | 设计按 `reminder-schedule-config` 场景允许空数组；实现保存并保留规则，列表/编辑区明确提示该规则不会触发提醒；调度单测覆盖空 `fireTimes` 不触发 | 需求提出者复核确认；若产品改口径需同步修改 `validateReminderRuleInput`、UI 提示与调度测试 |
| PU-5 | 规则删除二次确认文案/交互风格 | ✅ 接受（实现缺省方案，refine 可微调） | 采用 `window.confirm('确定删除该待办提醒规则？')`，取消/确认行为符合设计要求；无额外 UI 弹层 | 如需统一弹层样式可在后续 refine 调整文案/样式，不影响接口契约 |

## 3. 人工验收执行记录（待人工填写）

- 执行人 / 日期：
- 环境（Windows 版本 / 显示缩放 / 显示器数量 / 是否断网）：
- 执行清单：`test-cases/weekly-report-notes/manual-validation.md`
- 通过项数 / 总项数：
- 未通过项及处理结论（含回退/修正方案）：
- 待确认项最终结论：PU-1 / PU-2 / PU-3 / PU-4 / PU-5

## 4. 结论

- 自动化可验证部分：`npm test`（95 通过）、`npm run typecheck`、`npm run build` 全部通过；静态核对无外链/硬编码色值，许可文件与 7 尺寸 ICO 就绪。
- 人工验收部分：尚未由人工在真机执行，PU-1~PU-3 待用户确认，PU-4/PU-5 按当前设计接受并待需求提出者复核；不将待确认项静默记为通过。
