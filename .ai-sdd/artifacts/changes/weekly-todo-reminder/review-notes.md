# Review Notes — weekly-todo-reminder

> 记录本轮 apply 的偏差、假设、验证证据与待确认项。创建/更新：2026-12-09。

## 1. 执行与验证证据

| 项 | 命令/方式 | 结果 |
|---|---|---|
| 依赖锁定 | `npm view electron/electron-builder/electron-vite/vue/better-sqlite3/vitest` | electron 45.6.2、electron-builder 26.18.0、electron-vite 6.0.0、vue 3.5.47、better-sqlite3 13.2.0、vitest 5.1.2；另 vue-router 4.6.5、typescript 5.9.3 |
| 原生模块冒烟 | Node 与 `npx electron scripts/smoke-electron-sqlite.cjs`（脚本已清理） | 两侧均可直接 `require('better-sqlite3')`；Electron 45.6.2 / N-API 10 / SQLite 3.54.1，无需 electron-rebuild |
| 节假日数据 | `node scripts/fetch-holidays.mjs` | version=20261209；2026=33 天、2027=29 天；抽查 2026-01-01 元旦、2026-02-17 春节、2026-10-01 国庆节、2027-01-01 元旦 均正确 |
| DDL 空库验证 | 临时内存库执行 `sql/schema-v1.sql`（脚本已清理） | 6 表 5 索引创建成功；week_start UNIQUE 与外键级联删除生效；未触碰用户库 |
| 开发启动 | `npm run dev` | userData 建库、3 行提醒种子、导入 62 条节假日；日志无 ERROR |
| 类型检查 | `npm run typecheck` | 退出码 0 |
| 单元测试 | `npm run test` | 6 文件 / 29 用例全绿 |
| 生产构建 | `npm run build` | main/preload/renderer 产物生成 |
| Windows 打包 | `npm run build:win` | 产出 `dist/周报便签-Setup-0.1.0.exe` |
| UI 预览 | 临时 Electron 截图脚本（已清理） | 6 页面截图落盘 `reports/weekly-report-notes/ui/`，无渲染 console 错误 |

## 2. 原型返工说明（用户补充要求）

原型制品：`openspec/sdlc-agent/原型设计分身/周报便签/`。

- **已采纳**：青墨工作笺视觉令牌（雾灰/纸白/墨青/石灰/青碧/陶红）、236px 侧栏 + 顶部栏、今日页大日期与 composer、连续待办列表、五日装订尺、周汇总两组清单、设置分区行、提醒小窗青碧顶栏、Toast/骨架/空态样式、可见 focus 与 reduced-motion。
- **保留业务口径优先于原型**：
  - 原型“提醒时间可调”未采纳：design 明确提醒时点固定（11:30/16:30），`reminder_setting` 不开放编辑。
  - 原型“周五 15:00”文案未采纳：以 design 的 16:30 为准。
  - 原型“复制本周待办”未采纳：design D14 只定义整篇汇总复制，17 个 IPC 通道中无该能力，避免新增接口。
  - 原型侧栏“打开提醒小窗”链接未采纳为可点击入口：17 个 IPC 通道不含“打开小窗”，实际入口为系统通知与托盘菜单；侧栏保留静态提示文案。
  - 原型演示状态选择器（loading/empty/error 切换）未实现：属于原型工具能力，不属于产品功能。
  - 品牌名使用产品名“周报便签”，未使用设计方向名“青墨工作笺”，避免与安装包/托盘名称不一致。
- 五日装订尺的每日条目数：`SummaryItemDTO` 不含 `todoDate`，为不改 17 通道契约，页面额外调用 `todo:list({filter:'all'})` 建立 todoId→日期映射后计算，仅展示用途。
- 原型中“删除确认 dialog / 退出确认 dialog”在实现中使用 `window.confirm`（渲染层）与主进程托盘确认框；未引入额外 UI 库。

## 3. 偏差与实现决策

| # | 事项 | 处理 | 依据 |
|---|---|---|---|
| D-1 | electron-vite 开发态 `app.isPackaged` 为 true（以入口文件启动），原用 `app.getAppPath()` 的资源路径错误指向 electron/dist | 改为以 `ELECTRON_RENDERER_URL` 判断开发态，资源路径取 `__dirname/../../resources`；打包态取 `process.resourcesPath` | 实测日志定位；修复后开发态成功导入 62 条节假日 |
| D-2 | electron-builder 默认触发 `@electron/rebuild`，构建机无法下载 node headers | `electron-builder.yml` 设 `npmRebuild: false`；better-sqlite3 v13 N-API 预编译已验证可直接在 Electron 加载 | T0.3 冒烟证据 |
| D-3 | 托盘/设置两条退出路径的二次确认位置 | 托盘退出由主进程 `dialog` 确认；`settings:quit` 由设置页 `confirm` 后直接退出（避免双重确认） | design §5.3、§7.2 |
| D-4 | 全局“提醒总开关”对周五自动汇总的影响未在 design 明写 | 关闭总开关时，定时提醒与自动汇总都不触发（调度整体停用） | 避免“已关闭提醒仍自动生成”的不一致；已登记 coding-assumptions |
| D-5 | 周五 16:30 汇总幂等键 | 使用 `fired:<date>:summary` 独立键，避免提醒键在临界重启场景下导致汇总漏生成 | 至多一次语义；见 coding-assumptions |
| D-6 | 开发态首次自启默认值 | 开发态不写系统 Run 注册表，仅写入 `autolaunch_initialized=1`；打包态首次启动默认开启 | 防止开发机被写入 electron.exe 自启项 |
| D-7 | 节假日数据源 | 构建脚本优先 npm 镜像 `chinese-days@2.0.0`（含 2026/2027，按官方公告整理），GitHub raw/jsDelivr 兜底；仅取放假日期，剥离调休上班 | 设计 D6 要求构建期拉取、运行期零网络；本机直连 GitHub 失败，npm 镜像可达 |
| D-8 | 逐任务证据注释 | 未在 44 个任务下逐条追加证据，改为本文件 + `tasks.md` 末尾“Apply 证据”汇总 + `unit-test-report.md` | 降低 tasks.md 噪声；验收命令真实执行并记录 |

## 4. GitNexus

- 本 change 为绿地：工作区初始无 `package.json`/`src/`，不存在可分析的既有符号。
- 按 AGENTS.md“绿地阶段无符号时跳过 impact”执行：未运行 impact/rename；`detect_changes` 未执行。
- 复核证据：`gitnexus_list_repos` 返回 `total: 0`（无已索引仓库），E1 增强检查已标注跳过。
- 后续首个功能变更开始，需先执行 `npx gitnexus analyze`，再按 GitNexus 规则执行 impact 与 detect_changes。

## 5. 占位扫描

- 对 `written-files.txt` 中全部源码执行 `TODO|PENDING` 检索：0 命中。
- `placeholder-scan: 0 处已补全/撤销，0 处仍阻塞，0 处遗漏登记`。

## 6. 待确认项（< 5，未触发暂停门禁）

| # | 待确认项 | 状态 |
|---|---|---|
| P-1 | T10.2：DDL 是否执行到本地 SQLite 工具库核对 | [已解决] 2026-12-09 用户确认后执行到工具库；与运行期库结构一致（11 对象、无差异），用户库仅只读 |
| P-2 | T10.3：安装包在目标 Windows 机器安装与 10 条验收 | 未执行，等待用户人工验收 |
| P-3 | 占位图标是否替换为正式品牌图标 | 当前为可替换占位 `.ico`，不阻塞 |

## 7. Post-apply follow-up（2026-12-09 用户追加需求）

> 以下为提交 `a6cf91e` 之后用户追加的调整，已实现并通过 typecheck/单测/构建；**尚未提交 git**。

| # | 用户需求 | 实现 |
|---|---|---|
| F-1 | 顶部系统边框/菜单不符合风格 | 主窗口改为 `frame:false` + 自绘标题栏（拖动、双击最大化、最小/最大/关闭），移除应用菜单；新增 `window:minimize / window:toggleMaximize / window:close` 3 个 IPC 通道 |
| F-2 | 开启开机自启失败（管理员启动） | 修复 `setLoginItemSettings` 与 `getLoginItemSettings` 使用同一组 `path/args`；兼容无参旧读取。注册表已存在 `com.weeklyreport.notes` 项，原因为读写参数不一致导致误判“未生效” |
| F-3 | 移除提醒小窗，改 Windows 系统通知 | 删除提醒小窗窗口/页面/通道/路由/事件；`Notification` 点击打开主窗口；通知正文为“今日新增 X 条 · 已完成 Y 条 · 待处理 Z 条” |
| F-4 | 移除侧栏无意义提示 | 删除“本地工作空间 / 数据只留在此设备 / 工作日 11:30 / 16:30 提醒”整块侧栏页脚 |
| F-5 | 预览纯文本时自动复制 | 周汇总“点击预览并复制纯文本”展开时自动调用 `summary:copy` 写入剪贴板并 Toast |
| F-6 | 周汇总可查看本周其他日子 | 五日装订尺可点击按日筛选两组清单，支持“查看整周”重置 |
| F-7 | 全部待办增加更多筛选 | 新增 当天/近24小时/近7天/近14天/近30天/全部 + 自定义开始/结束时间（datetime-local）与“结束时间跟随当前时刻” |
| F-8 | 通知只提示是否有完成/新增，点击打开主页 | 通知仅展示计数摘要；点击/通知不可用时均打开主窗口 |

**契约影响**：删除 `reminder:getPayload`、`reminder:open`；新增 3 个窗口控制通道。当前 IPC 白名单为 19 个通道、事件为 2 个。该 follow-up 超出原 design/specs 的“17 通道 + 提醒小窗”描述，`design.md`/`specs` 未改动；归档前需同步设计或拆分为后续 change。

**验证**：`npm run typecheck` 通过；`npm run test` 29 例全绿；`npm run build` 与 `npm run build:win` 通过；UI 预览截图落盘 `reports/weekly-report-notes/ui-followup/`（无渲染 console 错误）。

## 8. 其它

- 运行期无网络请求：主进程与渲染层均无 fetch/axios/WebSocket；CSP 仅允许 dev server 的 ws。
- 日志不记录待办正文：仅记录阶段、错误消息与栈。
- `settings:get` 的 `holidayYears` 来自 `holiday` 表实际覆盖年份；设置页逐年读取条目数。
