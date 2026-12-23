# review-notes — desktop-pet-subsystem

## Phase 1.1 复用验证结论

- `src/main/db/schema.ts` 中 `app_setting` 表已存在（`CREATE TABLE IF NOT EXISTS app_setting`），无需新增表/字段/索引，无 DDL 产物。
- `SettingRepository.get/set` 可读写任意 key；本次仅新增 `delete(key)`，未改动既有 `deleteFiredBefore` 与提醒规则方法。

## 与设计的偏差 / 工程决策

| # | 项 | 说明 |
|---|---|---|
| 1 | 命中区坐标口径 | 已依据 dsh-pet `HIT_BOX {200,50,440,335}`（640×360 画布）与 462 窗口换算为矩形 `{x:144,y:137,width:173,height:206}`；渲染层对矩形按 `size/manifest.size` 缩放，`alphaMask` 按遮罩图比例采样。已登记到 `coding-assumptions.md` A4。 |
| 2 | 宠物窗口内浮层空间 | 默认尺寸回填为 dsh-pet 默认宽度 462（窗口 462×462，16:9 视频垂直居中），浮层空间较占位 96 明显改善；真实素材下仍需人工确认清单/菜单展示。列入 `human-config-checklist.md` 待人工确认。 |
| 3 | Vite 复制宠物包 | 使用 renderer 自定义插件在 `writeBundle` 递归复制 `src/renderer/pet-packs` → `out/renderer/pet-packs`（`fs.cpSync` 在本机 Electron-Vite 构建中出现原生崩溃，改为显式递归 copyFileSync，构建退出码 0）。 |
| 4 | 旧 `widget_collapse` 样式类 | `WidgetApp.vue` 标题栏「收起为浮标」按钮已移除；`widget-collapse` 仍用于卡片「今日已完成」折叠按钮，保留 CSS。`base.css` 中不再使用的 `.reminder-link` 样式未清理（最小改动）。 |
| 5 | 导演状态机与气泡优先级 | `PetStateMachine` 增加 `canAcceptPriority` 供 `PetBubblePolicy.decide` 使用；非锁定态允许 `force` 打断（新增待办打断 celebrate），提醒锁定期间一律拒绝低优先级。 |
| 6 | 默认气泡模式 | `PetDirector.init()` 仅推送语义态不产出气泡；`refresh()` 配置变化时同样不产出新气泡。 |

## placeholder-scan

- 扫描 `written-files.txt` 对应源文件中的 `TODO` / `PENDING`：0 处。
- 说明：占位素材/常量均以命名常量、manifest 占位与 `coding-assumptions.md` 记录，无 `// TODO` 残留。

## 待确认项（未解决）

Phase 0.1 已基于用户手动下载的 `dsh-pet-main` 快照完成核对与回填（证据见 `reports/weekly-report-notes/dsh-pet-evidence.md`），原 T-4/T-11/T-7/T-8/T-9 已解决；当前未解决项：

1. T-3 休眠触发条件与最终冷却/时长（阶段 3；本期仅骨架常量）
2. 10.1 关于页文案与内置素材许可需用户最终确认（任务保持 `- [ ]`）

保留差异（契约优先，已写入 coding-assumptions A9/A10）：拖拽阈值 4px（dsh-pet 为 5px）；位置夹取在 workArea 内（dsh-pet 允许外挂留 24px 命中区）；窗口为方形 `size×size`（16:9 视频居中），如需 16:9 窗口需调整 contracts 数据契约。

## Phase 6 归档脚本兼容性说明

- `collect_changed_files.py --change desktop-pet-subsystem --workspace "." --output ".ai-sdd/artifacts/changes/desktop-pet-subsystem"`：退出码 2。原因：`project-profile.yaml` 中单仓 `repositories[0].path: "."`，脚本 `path_in_repo()` 要求路径以 `./` 开头（但 `norm()` 会去掉 `./`），导致清单全部被判定为 outside configured source repositories。
- `validate_phase6_artifacts.py --change desktop-pet-subsystem --workspace "."`：退出码 2。原因：脚本 `load_code_repo_roots()` 将 repo 根解析为 `"."`，`is_source_snapshot()` 要求 changed-files 的相对路径首段等于 `"."`，对根目录单仓无法满足。
- 处理：按 `written-files.txt` 以等价方式归档源文件到 `changed-files/` 并生成 `changed-files.md`；未修改 skill 脚本与 `project-profile.yaml`。建议后续修正两个脚本对 `path: "."` 的兼容。

## 测试与验证记录

- `npm run typecheck`：退出码 0。
- `npm test`：退出码 0，17 文件 / 126 用例全部通过。
- `npm run build`：退出码 0，产出 `out/renderer/pet.html`、`out/renderer/pet-packs/default-fish/manifest.json` 与 5 段 webm 素材（idle/focus/celebrate/alert/sleep.webm，共约 2.1MB），无 `reminder.html`、无 `widget.html`。
- `npm run build:win`：退出码 0，产出 `dist/周报便签-Setup-0.1.3.exe`。

## 追加修复（用户人工测试反馈，2026-12-23；用户明确指令，超出原 spec/contracts）

1. **宠物不可见 + 滚动条**：`PetWindowManager.init()` 对迁移/历史坐标按当前 `size` 调用 `resolveVisiblePosition` 回退可见区并持久化；`pet.html` 增加全屏无滚动条透明 reset；`petPackLoader` 改为 Vite 静态 `import.meta.glob` 打包 manifest，避免 `file://` fetch 失败；`PetStage` 增加 `preload="auto"` 与显式 `video.play()`。
2. **移除桌面组件（卡片）**：删除 `widgetWindow.ts`、`ipc/channels/widget.ts`、`WidgetApp/WidgetRoot/widget.html/widget.ts`、`widgetWindow.spec.ts`；移除 `widget:*` IPC、`WidgetStateDTO/Patch`、托盘/设置/侧边栏入口与 Vite widget 入口。`widget_shortcut` 配置键保留用于宠物显隐快捷键。该项与 contracts D12「保留卡片」冲突，按用户最新指令执行。
3. **周汇总改按日总结并移除备注**：`SummaryPage` 移除备注区与整周切换，始终按选中日期展示当日完成/未完成；默认选今天（历史周选周五）；复制改为按日（`summary:copy` 新增可选 `date`，`SummaryCopyService` 按 `todoDates` 过滤且不再输出备注段）；`HistoryPage` 移除备注文案。后端 weekly 快照/自动生成周期未改，仅展示与复制口径按日。

## 追加修复 2（用户人工测试反馈，2026-12-23；0.1.4）

1. **待办气泡关不掉 / 右键菜单点击失灵**：鼠标移到浮层时离开命中区会重新开启整窗穿透 → `PetStage` 增加 `interactive` 守卫（浮层打开强制可点击），根节点/背景点击与 Esc 收起；`PetWindowManager`/`PetDirector` 按实例独立维护清单。
2. **待办气泡改为 dsh-pet 原生风格**：`PetChecklist.vue` 白色半透明圆泡 + 底部小尾巴 + 圆体字 + 勾选框，超长文本省略并 `title` 显示完整内容。
3. **右键菜单保留原生操作**：`manifest.json` 新增 `actionGroups`（16 组 115 个 dsh-pet 动画，随机分类组标注 `random: true`），菜单支持分组折叠点播；资产回填全部 115 段 webm。

## 追加修复 3（用户人工测试反馈，2026-12-23；0.1.5）

1. **左键 toggle 待办气泡**：`PetDirector.handleIntent('left-click')` 已有清单则关闭；无待办返回 `accepted:false` 供渲染层播放随机动作。
2. **待办气泡去滚动条**：`PetChecklist.vue` 移除 `max-height/overflow-y:auto`。
3. **移除该宠物 + 退出语义澄清**：新增 `menu-remove-pet` 意图与 `PetWindowManager.removeInstance()`（销毁窗口、持久化、至少保留 1 只），`PetInstanceViewDTO` 增加 `canRemovePet`；右键菜单新增「移除该宠物」，原「退出」改名「退出应用」（仍为退出应用而非删除宠物）。历史遗留的 `pet-2` 实例可由用户手动移除；`init()` 增加同 id 去重防御。
4. **完成任一待办即庆祝**：`PetDirector.recompute` 对任何 `status && completed` 进入 `celebrate`，6s 后回常规态；新增待办仍打断庆祝。
5. **无待办左键 / 待机 30s 随机动作**：`pickRandomAction` 从 `random: true` 动作组抽取（排除上一次）；`PetStage` 增加 `overrideIsAction` 互斥（播放中忽略新动作，不覆盖不排队）并抛出 `action-start/action-end`；`PetApp` 在语义 `idle`、无浮层、无动作播放时每 30s 随机播放一次。
6. **动作全部加入右键菜单**：115 个动画 16 组全部可点播，分组可折叠。
7. 关于「alt+ctrl+w 出现两只宠物」：代码路径中快捷键仅调用 `toggleVisibility()`（hide/show），不创建实例；用户库中 `pet-2` 为历史「新增宠物」产生的持久化实例，故 `showAll()` 一次显示两只。本轮通过「移除该宠物」清理并提供去重防御，未改快捷键语义。

- 本轮验证：`npm run typecheck` 退出码 0；`npm test` 退出码 0（17 文件 / 131 用例通过）。
