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
- `npm test`：退出码 0，16 文件 / 128 用例全部通过。
- `npm run build`：退出码 0，产出 `out/renderer/pet.html`、`out/renderer/pet-packs/default-fish/manifest.json` 与 5 段 webm 素材（idle/focus/celebrate/alert/sleep.webm，共约 2.1MB），无 `out/renderer/reminder.html`。
