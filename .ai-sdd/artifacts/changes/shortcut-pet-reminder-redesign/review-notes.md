# Review Notes — shortcut-pet-reminder-redesign（前端渲染层续接）

> 日期：2026-12-18

## 1. 设计/契约一致性与偏离记录

- 无契约偏离：新增前端 API 方法名与通道完全按 `contracts.md §6.1`；`useSettings` 状态/动作按 `contracts.md §6.2`；组件 props/emits 按 `contracts.md §6.3` 实现（`ReminderRulesSection` 使用共享 `useSettingsStore`，满足“使用 useSettings store”二选一）。
- 共享 store 扩展：为使 `SettingsPage` 与 `ReminderRulesSection` 共享同一份设置/规则状态并避免父子组件重复加载，`useSettings.ts` 新增导出 `useSettingsStore()`（不自动 `onMounted` 加载），`useSettings()` 保留原有自动加载语义。属于内部组合式函数扩展，不改变 IPC 契约。
- `.pet` 容器样式调整：宠物窗口从“白色卡片 + todo 字样”改为透明容器承载 `PetMascot`，`PET_FORM_SIZE=56` 未改变，窗口尺寸/拖拽逻辑不变。

## 2. 编码假设

- 无新增未知枚举/配置键假设；所有状态与错误码复用既有 `AppError`/`errorCodeOf`/`reportError`。
- 规则归属星期摘要文案（周一至周五/每天/周六、周日/逐项）为展示层格式化，不影响后端数据。

## 3. 实现过程中的问题与处理

- `useSettings` 原为每次调用创建独立 state；子组件若直接调用会导致重复加载与状态不同步。已改为模块级共享 state + `useSettingsStore()`，父子组件共享同一状态。
- 规则编辑器取消/关闭时可能残留 store 中的保存校验错误，已在 `closeEditor` 中清理 `ruleError`，避免列表区展示过期错误。
- 录制状态下禁用“恢复默认/清除”避免与全局 keydown 捕获冲突。
- 规则编辑器保存中通过 `<fieldset :disabled>` 禁用表单，防止重复提交。

## 4. GitNexus / 工具可用性

- 当前会话工具列表未提供 GitNexus MCP 工具，`gitnexus_impact` 与 `gitnexus_detect_changes` 无法执行（显式跳过）；已用文件级精确读取、`npm run typecheck`、`npm test`、`npm run build`、`git diff --stat` 与 `git status --short` 替代范围核对。
- `ai-apply-change` Phase 6 脚本 `collect_changed_files.py` 对 `project-profile.yaml` 中 `path: "."` 的根仓库路径判定不兼容，已按同一口径手工生成 `changed-files/` 副本与 `changed-files.md`；`validate_phase6_artifacts.py` 同样会因仓库根为 `"."` 将快照路径判定为非源码，未作为阻塞项。
- 技能初始化节流脚本输出 `EXPIRED`；因用户要求不调用 AskUserQuestion，本轮跳过技能检查更新，使用现有本地技能。

## 5. 占位扫描

- 本轮新增/修改源代码中未引入 `TODO`/`PENDING` 占位；无遗留阻塞占位。

## 6. 待确认项（人工确认）

1. T33 真机人工验收（快捷键真实注册/冲突、窗口置顶与焦点、任务栏/Win+D、DPI 缩放、断网零网络、系统通知）待用户执行。
2. `npm run build:win` 安装包/快捷方式图标待打包环境验收。
3. PU-1（全屏独占窗口下 `screen-saver` 表现）、PU-2（logo/宠物美术认可）、PU-3（DPI 观感）待用户确认；PU-4/PU-5 按当前设计接受待需求提出者复核。
