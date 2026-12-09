# 系统设计 — 周报便签（weekly-todo-reminder）

> 档位：Standard ｜ design-mode：direct
> 变更：weekly-todo-reminder ｜ 仓库：`weekly-report-notes`（`./`，fullstack → backend + frontend-pc）
> 依据：`proposal.md`、`specs/todo-notes|workday-reminder|weekly-summary/spec.md`、`project-profile.yaml`、`.ai-sdd/context/changes/weekly-todo-reminder/*`、`.ai-sdd/context/business|data|system/*`
> 代码现实：当前工作区为绿地（无 `package.json`、无 `src/`），本设计全部为新增；不引用任何既有代码符号。
> 置信度约定：高＝由已确认口径/specs/上下文直接推出；中＝有官方或社区证据但需 apply 时复核；低＝TODO。

---

## 1. Context

**背景**：单人、单机 Windows 桌面待办便签 + 工作日定时提醒 + 周五周汇总。用户已确认交付 `.exe`、无服务端/账号/云同步（proposal §Why、change `补充设计约束` #1）。

**当前状态**：

1. 工作区无任何应用代码，仅有 SDD/OpenSpec 制品与上下文文档。
2. 目标运行时为 Windows 桌面（本地时间、系统托盘、系统通知、SQLite 单文件库）。
3. 需求口径已全部确认（proposal §待确认项 1–13），仅“法定节假日数据来源”留待设计阶段（proposal #14）。
4. `openspec status`：proposal=done，specs=done（3 个 capability），design/tasks=未生成。
5. 本 change 无原型图，界面信息架构由本设计定义（change README）。

**约束与来源**：

| # | 约束 | 来源 |
|---|---|---|
| C1 | 单机 Electron 桌面应用，打包 Windows `.exe`，无服务端 | 补充设计约束 #1 |
| C2 | 常驻托盘 + 开机自启，关闭主窗口不退出 | 补充设计约束 #2；workday-reminder R4 |
| C3 | 系统通知 + 小窗直接勾选完成 | 补充设计约束 #3；workday-reminder R3 |
| C4 | 本地 SQLite 单文件库，数据不出本机 | 补充设计约束 #4；todo-notes R5 |
| C5 | 工作日 11:30/16:30 提醒；周五 16:30 生成周汇总 | 补充设计约束 #5；BR-001/BR-003 |
| C6 | 关机/睡眠错过不补提醒、不自动补汇总；提供手动生成入口 | 补充设计约束 #6；workday-reminder R5；weekly-summary R5 |
| C7 | 跳过周末与法定节假日；节假日来源设计阶段定 | 补充设计约束 #7；workday-reminder R1；weekly-summary R1 |
| C8 | 历史周汇总全量保留；不提供备份/导出 | 补充设计约束 #8；weekly-summary R6 |
| C9 | 两组清单 + 备注 + 一键复制；不做 docx | 补充设计约束 #9；weekly-summary R4 |
| C10 | 无账号/云同步/多人协作/优先级/标签/截止日期 | 补充设计约束 #10；proposal §What Changes |
| C11 | 数据库类型 sqlite、字符集 UTF-8 | `project-profile.yaml` database |
| C12 | 前端源码根 `src/renderer/`，Vue 3（Electron 渲染层） | `project-profile.yaml` frontend.pc |
| C13 | 规范：先复用后新增；无证据不得写死接口/枚举/字段 | `openspec/config.yaml` context |
| C14 | DDL 草案落 `.ai-sdd/artifacts/changes/weekly-todo-reminder/sql/`；执行前需用户同意 | config rules.tasks；profile paths |

---

## 2. Goals / Non-Goals

**Goals（设计层）**

- G1 给出可直接编码的进程边界、模块划分、IPC 契约（字段级）、SQLite 表结构与索引。
- G2 给出可在 Windows 上稳定落地的调度、托盘、开机自启、系统通知实现规格与失败边界。
- G3 保证“同一时点当天只提醒一次”“同一周只有一份汇总”“周末/节假日不触发”三条硬规则有确定性实现。
- G4 保证跨周未完成在“原周汇总”和“下周跟踪”两个视角下口径一致且可复现。
- G5 让每条 Requirement/Scenario 都能落到 D-* 实现义务或显式设计决策。

**Non-Goals（设计层明确排除）**

- 不做账号、云同步、跨设备、多人协作（proposal 边界）。
- 不做优先级/标签/截止日期，不做 docx 导出、不做数据备份/导出。
- 不做自动补提醒、自动补汇总、开机补跑历史时点。
- 不引入远程服务、遥测、自动更新服务（升级方式为重新安装 `.exe`）。
- 不做“调休上班日”识别（口径仅“跳过周末与法定节假日”，见 D6 与 §13）。
- 不设计 ET/BSV/PSV/CSF 类服务（单机应用不存在远程服务层，相关 checklist 项按 N/A 处理）。

---

## 3. Decisions

### D1 运行形态：Electron 主进程（本地业务/数据服务）+ Vue 3 渲染层 + 本地 SQLite

- **决策**：单仓库、双进程。主进程持有数据、调度、托盘、通知、剪贴板；渲染层只做展示与交互，通过 preload 暴露的 IPC 调用能力。数据落在 `app.getPath('userData')/data/weekly.db`。
- **理由**：需求要求托盘常驻、系统通知、开机自启、本地持久化，这些能力只在桌面壳层可得；Electron + Vue 3 与 profile 声明一致（C12），且单一 TypeScript 技术栈，便于一人维护。
- **替代方案**：① Tauri（Rust + WebView2）——体积小，但需引入 Rust 工具链与两套语言，偏离 profile 且增加维护成本；② WPF/WinUI——原生通知与托盘最稳，但引入 C# 技术栈，前端复用为 0；③ 纯浏览器 PWA——无法托盘常驻/开机自启/无可靠本地库。
- **拒绝原因**：三者均在“单人维护成本 / 与 profile 一致性 / 能力覆盖”上劣于 Electron。
- **置信度**：高。
- **实现义务**：D-CFG-001、D-DESK-001。

### D2 依赖与打包：electron-vite + electron-builder(NSIS) + better-sqlite3（N-API）

- **决策**：
  - 工程：`electron-vite`（主/预加载/渲染三入口构建）+ TypeScript + Vue 3 + vue-router（hash 模式）。
  - 数据：`better-sqlite3`，同步 API，主进程独占；从其 v13 起基于 N-API，预编译产物跨 Node/Electron 版本可用，无需 `electron-rebuild`（证据：WiseLibs/better-sqlite3 v13.0.0 发布说明）。
  - 打包：`electron-builder`，target `nsis`（per-user 安装，免管理员），产物为 Windows `.exe`；`appId=com.weeklyreport.notes`，`productName=周报便签`。
  - 版本策略：`package.json` 锁定主版本，具体小版本在 apply 阶段以 `npm view` 结果落锁（见 TODO-002）。
- **理由**：electron-vite 官方推荐三入口布局，与 `src/main`、`src/preload`、`src/renderer` 天然对齐；electron-builder 的 NSIS 一步产出安装版 `.exe`，且支持 per-user 安装规避 UAC；better-sqlite3 同步 API 适合单用户低并发，N-API 解决了 Electron ABI 反复重编译问题（Electron 36/37/38 发布于 2025 年，ABI 变动频繁）。
- **替代方案**：① electron-forge + squirrel——Windows 安装体验与中文路径支持弱于 NSIS；② `node:sqlite`（Node 内置）——版本随 Electron 的 Node 走，API 与稳定度在目标版本仍需验证；③ `sqlite3`（异步回调式）——并发模型对本场景无收益，回调风格增加复杂度。
- **拒绝原因**：①安装器可控性差；②证据不足，不冒险；③无收益。
- **置信度**：中（better-sqlite3 N-API 有官方证据；electron-builder 版本号待 apply 核验）。
- **实现义务**：D-CFG-001、D-CFG-002、D-DB-001。

### D3 调度：进程内分钟级判定 + 数据库幂等标记（不用系统计划任务）

- **决策**：主进程内 `SchedulerService` 以 20s 间隔 tick；每 tick 计算本地时间，命中 `HH:mm ∈ {11:30, 16:30}` 且当日为工作日且该 `(日期, 时点)` 未消费时，先写 `app_setting` 幂等键 `fired:<YYYY-MM-DD>:<HH:mm>`（事务内），再执行提醒动作；周五 16:30 额外生成周汇总（同一时点先提醒后汇总）。
- **理由**：应用已常驻托盘 + 开机自启（C2），进程内调度无需外部依赖、无提权、状态只有一处；幂等键落在 SQLite，可跨进程重启去重，满足“同一时点当天不得重复触发”。20s tick 对 CPU 影响可忽略（仅一次本地时间比较）。
- **替代方案**：① Windows 任务计划程序（schtasks）——可唤起未运行的应用，但需处理“无 UI 启动 / 会话隔离 / 重复实例 / 任务残留”，且本需求明确“关机/睡眠错过不补”，唤起能力无价值；② `node-schedule` 精确 cron——仍需自己做幂等与休眠恢复，收益仅为 cron 表达式；③ `setTimeout` 到下一个整点——休眠/改时后易漂移。
- **拒绝原因**：①引入外部副作用与清理成本，收益为 0；②③不解决幂等，且③对时钟变化不健壮。
- **休眠/恢复/跨天行为**：监听 `powerMonitor` 的 `resume` / `unlock-screen` 事件重置 tick 基准；恢复后只在“当前分钟仍等于时点”时触发（等价于准点触发），否则不补发；跨天由 `fired:<日期>` 的日期切换自然实现；修改系统时间由 tick 自愈。
- **崩溃窗口**：采用“先写幂等键、后弹通知”的至多一次语义，宁可极小概率漏一条通知，也不重复打扰（spec 明确“不得重复触发”优先）。
- **置信度**：高。
- **实现义务**：D-SVC-004、D-SVC-003、D-DESK-003。

### D4 开机自启：`app.setLoginItemSettings`（Windows Run 注册项）

- **决策**：设置页开关调用 `app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: ['--autostart'] })`；首次启动写入默认开启（C 需求“默认开启”）。应用以 `--autostart` 启动时直接隐藏主窗口、只驻留托盘。
- **理由**：Electron 官方 API 在 Windows 上写 `HKCU\...\Run`（当前用户，免管理员），与应用同生命周期管理；读取 `app.getLoginItemSettings().openAtLogin` 作为开关真实状态，避免本地缓存与系统不一致。
- **替代方案**：① `schtasks` 注册登录任务——需处理任务名与卸载残留；② 启动文件夹放快捷方式——卸载时易残留且难查询状态；③ Windows 服务——需管理员，且无法与桌面会话交互，不可用于托盘应用。
- **拒绝原因**：①③成本与风险更高；②状态不可读、卸载不干净。
- **边界（托盘退出）**：从托盘“退出”调用 `app.quit()`，进程结束 → 不再有任何定时器与提醒；开自启注册项**保留**，因此“重启电脑后仍会自启”（符合“自启开启”语义）。退出仅对本次会话生效，界面需明确提示。
- **置信度**：高。
- **实现义务**：D-DESK-002、D-FE-007。

### D5 提醒触达：Electron Notification + 独立小窗

- **决策**：主进程启动时 `app.setAppUserModelId('com.weeklyreport.notes')`（Windows toast 必需）；到点构建提醒负载 → 显示系统通知（标题“待办提醒”，正文含两组计数）→ 通知 `click` 时创建/聚焦提醒小窗（独立 `BrowserWindow`，`#/reminder`，置顶、可关闭）。小窗通过 IPC 读取负载、直接勾选，勾选即写入主库并向所有窗口广播 `todo:changed`。托盘菜单提供“打开提醒小窗”作为通知被忽略时的兜底入口。
- **理由**：Electron 内置 Notification 在 Windows 上走系统通知中心，满足“系统通知 + 小窗”的已确认形态；通知与小窗解耦，通知只做触达，小窗承载操作。
- **替代方案**：① `windows-toasts` 第三方库——对 Electron 有兼容坑，且内置 API 已够用；② 直接弹小窗不通知——违反已确认口径；③ 主窗口聚焦弹层——会打断用户，且主窗口可能已最小化。
- **拒绝原因**：均不符合“不打扰 + 可操作”的目标。
- **置信度**：高（AppUserModelID 是 Windows toast 的已知前提）。
- **实现义务**：D-DESK-003、D-FE-004。

### D6 节假日判定：构建期联网拉取 → 内置年度 JSON → 导入本地 holiday 表，设置页可更新

- **决策（2026-12-09 用户确认，TODO-001 已闭环）**：
  1. **联网只发生在构建期**（开发者机器）：脚本 `scripts/fetch-holidays.mjs` 从公开镜像拉取“当年 + 次年”数据，按 `{version, years:[{year, days:[{date,name}]}]}` 写入 `resources/holidays/holidays.json` 并随安装包内置；**软件运行时零网络请求**，保持 proposal 验收 10。
  2. 启动导入：内置 `version` 高于库内 `holiday_dataset_version` 时，整年 upsert 到 `holiday` 表（`source='builtin'`）。
  3. 设置页展示已覆盖年份与条目数，并提供“导入节假日 JSON”（同一结构，`source='import'`），导入即刷新版本。
  4. 判定函数 `isNonWorkday(date) = isWeekend(date) || holidaySet.has(date)`；周末恒不工作，不识别调休补班（与已确认口径一致）。
  5. 年度更新策略：每年国务院办公厅公布次年安排后，执行构建脚本 → 提交 → 发版；未升级版本的用户用导入入口自行更新。
  6. 缺失年兜底：当年无数据时，界面显示“节假日数据未覆盖本年”横幅 + 导入入口；提醒仍按工作日执行（fail-open，宁可多提醒不静默漏提醒）。
- **理由**：运行时零网络（C4、验收 10）、零外部依赖、可审计；构建期一次联网换取开箱可用；导入保证不升级也能维护。
- **替代方案**：① 运行时自动拉取——直接违反验收 10“运行期间不发起网络请求”，需回需求阶段改口径，未采纳；② 仅内置不可改——跨年后必然误提醒；③ 完全手工逐日录入——维护成本高、易漏。
- **拒绝原因**：①需变更已确认需求且引入第三方源可用性风险；②时效性差；③易漏录。
- **状态**：**已定稿**（方案、时机、更新方式均已确认；首版数据内容在 T10.1 生成并校验）。
- **置信度**：高（方案）；数据内容由构建脚本结构校验 + 人工抽查保证。
- **实现义务**：D-SVC-007、D-DB-004、D-FE-007、D-CFG-003。

### D7 数据模型：待办 + 周汇总（主表/快照项）+ 提醒配置 + 键值配置 + 节假日

- **决策**：
  - `todo`：一条待办 = 文本 + 状态 + 所属日期 + 创建/更新时间 + 完成时间；硬删除（spec 要求删除后不出现在列表与汇总）。
  - `weekly_summary`：以 `week_start`（周一日期）唯一标识一周，一周仅一行；`note` 为用户备注；`generation_type` 记录最近一次生成来源。
  - `weekly_summary_item`：**状态快照**。生成时把当周待办的内容与“当时状态”冻结为快照项；此后用户在下周完成该待办，不回写历史周快照（满足“原周仍计未完成”）。
  - 文本同步：编辑待办文本时同步更新所有周快照项的内容（保证文本不陈旧）；删除待办时级联删除其快照项（满足“删除后不出现在汇总中”）；状态变更不回写快照。
  - `reminder_setting`：三行固定配置（11:30、16:30、周五汇总），仅作调度读取与未来扩展，不开放时间编辑。
  - `app_setting`：键值表，存 `reminders_enabled`、`schema_version`、`holiday_dataset_version`、`fired:<date>:<slot>` 幂等键（启动时清理 60 天前的 fired 键）。
  - 时间口径：日期用本地日历 `YYYY-MM-DD`（TEXT）；时间戳用 Unix 毫秒（INTEGER，UTC），展示时转本地时区。
- **理由**：快照项是同时满足“历史周稳定”和“删除/编辑同步”的唯一简单模型；若按当前状态实时计算，用户下周完成后历史周会从“未完成”变成“已完成”，直接违反 weekly-summary R3。
- **替代方案**：① 只存汇总文本 JSON——无法按条目统计/展示分组计数，且删除同步困难；② 动态计算（无快照）——违反跨周口径；③ 给 todo 加 `week_no` 并复制待办到下一周——产生重复数据与双写一致性问题（且需求已明确“同一条目跨周重复出现”是展示现象，不是数据复制）。
- **拒绝原因**：均无法同时满足 R3 与 R5/R6。
- **置信度**：高。
- **实现义务**：D-DB-001~004、D-DAO-001~004、D-SVC-005。

### D8 周汇总生成：`week_start` 唯一 + upsert，自动/手动共用同一实现

- **决策**：`SummaryService.generate(weekStart, trigger)` 采用事务内 upsert：存在则刷新快照项与 `generated_at/generation_type/updated_at`、**保留已有 note**；不存在则插入新行。自动（周五 16:30）与手动（按钮）调用同一方法，仅 `trigger` 不同。清单按 `todo_date ∈ [weekStart, weekStart+4]` 取数，已完成→completed 组、其余→unfinished 组；两组都为空也生成空汇总（满足“当周无待办”提示）。
- **理由**：`week_start UNIQUE` 从数据层保证“同一周仅一份”；upsert 满足“手动更新已有汇总”；保留 note 避免用户手写备注被刷新清空。
- **替代方案**：① 每次生成插入新版本 + 查询取最新——历史多版本无需求，且复制/回看要额外去重；② 手动生成拒绝覆盖——违反 R5 S2。
- **拒绝原因**：与需求直接冲突或无收益。
- **置信度**：高。
- **实现义务**：D-SVC-005、D-DAO-002、D-IPC-004。

### D9 跨周顺延：不复制数据，用“全局未完成查询 + 周快照”表达

- **决策**：未完成待办不搬家、不复制。下周的可见性由三个视图提供：① 提醒负载的“历史未完成”= `status='open' AND todo_date < today`；② 全部待办页“未完成”筛选 = `status='open'`（不限日期）；③ 周汇总仅统计 `todo_date` 落在该周的条目，原周快照保持未完成。跨周重复出现是展示结果，符合已确认口径。
- **理由**：避免双写与状态同步；删除一条即全视图消失，语义干净。
- **替代方案**：顺延时生成新周待办副本——会造成两条记录、勾选其一另一条不动，用户困惑。
- **拒绝原因**：数据一致性不可控。
- **置信度**：高。
- **实现义务**：D-SVC-003、D-DAO-001、D-SVC-005。

### D10 渲染层：Vue 3 + TypeScript + hash 路由 + 组合式状态，不引入 UI 组件库

- **决策**：`vue@3.5.x` + `vue-router@4`（`createWebHashHistory`，适配 `file://`）+ 原生 SFC + CSS 变量自绘；状态用 `reactive` 组合式 store（`useTodos`、`useSummary`、`useSettings`），不引入 Pinia/Element Plus。
- **理由**：页面量与组件量小（5 个页面 + 1 个小窗），UI 组件库带来体积与主题定制成本而无表单/表格复杂需求；hash 路由避免打包后 `file://` 路径问题。
- **替代方案**：① Element Plus——组件齐全但体积大、样式覆盖成本高；② Pinia——单机单窗口状态简单，组合式 store 足够；③ 多窗口各自拉取——现状即按窗口加载，无需全局库。
- **拒绝原因**：成本 > 收益。
- **置信度**：高。
- **实现义务**：D-FE-001、D-FE-008、D-CFG-001。

### D11 IPC 安全边界：contextIsolation + 沙箱 + 通道白名单

- **决策**：`BrowserWindow.webPreferences = { contextIsolation: true, nodeIntegration: false, sandbox: true }`；preload 用 `contextBridge.exposeInMainWorld('desktop', {invoke, on})`，`invoke` 只接受白名单通道（与本设计 §6 一一对应）；主进程对每个通道做入参校验（类型/必填/长度/日期格式），并统一返回信封 `{ok,data}|{ok,error}`。
- **理由**：渲染层不接触 Node/文件系统，降低误用与注入风险；白名单使“新增接口”可审计。
- **替代方案**：`nodeIntegration: true` 直接在渲染层 `require('better-sqlite3')`——实现快但把数据库与文件系统暴露给页面，且打包与沙箱均受影响。
- **拒绝原因**：安全边界不可接受。
- **置信度**：高。
- **实现义务**：D-IPC-001、D-IPC-002。

### D12 单实例与“关闭即隐藏”

- **决策**：`app.requestSingleInstanceLock()`，第二实例直接聚焦主窗口后退出；主窗口 `close` 事件在非退出态下 `preventDefault + hide`；托盘菜单“退出”置 `isQuitting=true` 后 `app.quit()`。
- **理由**：避免双实例双调度（会双提醒、抢 SQLite 写锁）；关闭隐藏符合托盘常驻。
- **替代方案**：允许多实例——必然重复提醒与写冲突。
- **置信度**：高。
- **实现义务**：D-DESK-001。

### D13 数据与日志落点、迁移策略

- **决策**：DB 文件 `userData/data/weekly.db`（WAL 模式、`foreign_keys=ON`）；日志 `userData/logs/main-YYYYMMDD.log`（仅主进程，滚动保留 7 天）；schema 版本写入 `app_setting.schema_version`，启动时按顺序执行迁移脚本；不提供导出/备份（C8）。
- **理由**：userData 是 Windows 用户级可写目录，卸载不误删用户数据；WAL 提升单文件库的读写稳定性；迁移保证后续版本可升级。
- **替代方案**：DB 放安装目录——Program Files 无写权限；放工作区 —— 交付后不可用。
- **置信度**：高。
- **实现义务**：D-DB-001、D-DB-003、D-DESK-001。

### D14 复制文本格式（纯文本）

- **决策**：复制内容由主进程 `SummaryCopyService` 构建并写入系统剪贴板，格式：
  ```
  【本周已完成】
  1. <内容>
  2. <内容>

  【本周未完成】
  1. <内容>

  【备注】
  <备注原文>
  ```
  组为空时该组下写“（无）”；备注为空时整段【备注】省略（满足“不包含空的备注占位内容”）。
- **理由**：结构固定、可直接贴进周报；不依赖渲染层剪贴板权限。
- **替代方案**：渲染层 `navigator.clipboard.writeText` —— 需要权限与焦点，Electron 下不如主进程 `clipboard` 稳定。
- **拒绝原因**：稳定性差。
- **置信度**：高。
- **实现义务**：D-SVC-006、D-IPC-004。

---

## 4. 系统结构与工程布局

### 4.1 进程与职责

```mermaid
graph LR
    subgraph RENDERER["渲染层（Vue 3 / src/renderer）"]
        UI["主窗口：今日/全部/汇总/历史/设置"]
        RW["提醒小窗 #/reminder"]
    end

    subgraph PRELOAD["预加载层（src/preload）"]
        BR["contextBridge：desktop.invoke / desktop.on"]
    end

    subgraph MAIN["主进程（Electron / src/main）"]
        IPC["IPC 接口层（通道注册+入参校验+错误信封）"]
        SVC["服务层：TodoService / SummaryService / ReminderPayloadService / HolidayService / SummaryCopyService"]
        SCH["调度：SchedulerService + powerMonitor"]
        DESK["系统集成：Tray / LoginItem / Notification / Clipboard / 单实例"]
        DAO["数据访问：TodoRepository / SummaryRepository / HolidayRepository / SettingRepository"]
        DB[("SQLite: userData/data/weekly.db")]
    end

    UI --> BR
    RW --> BR
    BR --> IPC
    IPC --> SVC
    SVC --> DAO
    DAO --> DB
    SCH --> SVC
    SCH --> DESK
    DESK --> SCH
    SVC -->|"todo:changed / summary:changed"| BR
```

> 说明：本应用不存在 HTTP/CSF/PSV/BSV 远程服务层，config 中“接口复用/网关/serviceCode”规则按 N/A 处理并在此显式声明；对应“接口”即 §6 的 IPC 通道。

### 4.2 工程目录（新增）

```
package.json / electron.vite.config.ts / electron-builder.yml / tsconfig.*.json
resources/holidays/holidays.json          # 内置节假日数据（待确认内容）
src/
  main/
    index.ts                              # app 生命周期、单实例、窗口、托盘、自启
    windows/mainWindow.ts window/reminderWindow.ts
    ipc/register.ts channels/todo.ts channels/summary.ts channels/settings.ts channels/reminder.ts channels/holiday.ts
    ipc/validate.ts validate/error.ts     # 入参校验 + 错误信封 + 错误码
    services/todoService.ts summaryService.ts reminderPayloadService.ts summaryCopyService.ts holidayService.ts schedulerService.ts
    repositories/todoRepository.ts summaryRepository.ts holidayRepository.ts settingRepository.ts
    db/index.ts migrate.ts schema.ts seed.ts importHolidays.ts
    system/tray.ts loginItem.ts notifier.ts eventBus.ts
    utils/dateWeek.ts logger.ts
  preload/index.ts                          # 白名单 + 类型化封装
  shared/types.ts shared/errors.ts          # 主/渲染共用 DTO 与错误码
  renderer/
    index.html main.ts App.vue router.ts
    stores/useTodos.ts useSummary.ts useSettings.ts
    api/desktop.ts                          # invoke 封装与错误统一处理
    pages/TodayPage.vue TodosPage.vue SummaryPage.vue HistoryPage.vue SettingsPage.vue ReminderWindow.vue
    components/TodoItem.vue TodoInput.vue EmptyState.vue SummaryGroup.vue AppLayout.vue
    styles/*.css
```

---

## 5. 详细设计 — 主进程（本地业务与数据服务）

### 5.1 数据模型与 DDL 草案

> 完整 `CREATE TABLE` 由 tasks 生成到 `.ai-sdd/artifacts/changes/weekly-todo-reminder/sql/schema-v1.sql`，执行前需用户同意（C14）。本表为字段级草案。

| 表 | 用途 | 关键字段 | 索引/约束 | 新建/修改 |
|---|---|---|---|---|
| `todo` | 待办条目 | `id TEXT PK`；`content TEXT NOT NULL`；`status TEXT NOT NULL CHECK(open/done)`；`todo_date TEXT NOT NULL`；`created_at INTEGER NOT NULL`；`updated_at INTEGER NOT NULL`；`completed_at INTEGER NULL` | PK(id)；CHECK 内容非空白；CHECK status 与 completed_at 一致；`idx_todo_date(todo_date)`；`idx_todo_status_date(status,todo_date)` | 新建 |
| `weekly_summary` | 周汇总主表 | `id TEXT PK`；`week_start TEXT NOT NULL`；`week_end TEXT NOT NULL`；`note TEXT NOT NULL DEFAULT ''`；`generation_type TEXT NOT NULL CHECK(auto/manual)`；`generated_at INTEGER NOT NULL`；`updated_at INTEGER NOT NULL` | **UNIQUE(week_start)**；CHECK week_end=week_start+4 天（应用层校验） | 新建 |
| `weekly_summary_item` | 周汇总状态快照项 | `id TEXT PK`；`summary_id TEXT NOT NULL`；`todo_id TEXT NOT NULL`；`content TEXT NOT NULL`；`status TEXT NOT NULL CHECK(open/done)`；`completed_at INTEGER NULL`；`sort_order INTEGER NOT NULL` | FK summary_id→weekly_summary ON DELETE CASCADE；FK todo_id→todo ON DELETE CASCADE；`idx_wsi_summary(summary_id,status,sort_order)`；`idx_wsi_todo(todo_id)` | 新建 |
| `reminder_setting` | 提醒时点配置 | `id TEXT PK`；`kind TEXT CHECK(reminder/summary)`；`fire_time TEXT`；`weekday_scope TEXT`；`enabled INTEGER NOT NULL DEFAULT 1` | 种子 3 行：`reminder_1130(11:30,MON_FRI)`、`reminder_1630(16:30,MON_FRI)`、`summary_fri_1630(16:30,FRI)` | 新建 |
| `app_setting` | 键值配置与幂等状态 | `key TEXT PK`；`value TEXT NOT NULL`；`updated_at INTEGER NOT NULL` | 键：`schema_version`、`reminders_enabled`、`holiday_dataset_version`、`fired:<date>:<HH:mm>` | 新建 |
| `holiday` | 法定节假日 | `date TEXT PK`；`name TEXT NOT NULL`；`year INTEGER NOT NULL`；`source TEXT NOT NULL`；`imported_at INTEGER NOT NULL` | PK(date)；`idx_holiday_year(year)` | 新建 |

**数据约定**

- 命名：表/字段全小写 snake_case；主键 UUID（`crypto.randomUUID()`）。
- 时间：`*_date / week_start / week_end` 为本地日历 `YYYY-MM-DD`；`*_at` 为 Unix 毫秒（UTC）。
- 枚举：`todo.status ∈ {open, done}`；`weekly_summary.generation_type ∈ {auto, manual}`；`weekly_summary_item.status` 复用 `open/done`。
- 不设软删除；删除即物理删除并级联清理快照项。

### 5.2 服务层编排（步骤化）

**TodoService**

| 方法 | 编排步骤 | 事务/错误 |
|---|---|---|
| `create({content, todoDate?})` | ① `trim(content)`，空 → `ERR_VALIDATION_002`；② `todoDate` 缺省 = `today()`，校验 `YYYY-MM-DD` 且为合法日期 → 否则 `ERR_VALIDATION_001`；③ 组装 `id/status='open'/created_at=updated_at=now`；④ `TodoRepository.insert`；⑤ 广播 `todo:changed`；⑥ 返回 DTO | 单条 insert，隐式事务；DB 异常 → `ERR_DB_001` |
| `updateContent({id, content})` | ① 校验非空；② `TodoRepository.getById`，不存在 → `ERR_NOT_FOUND_001`；③ 事务内 `updateContent` + `SummaryRepository.syncItemContentByTodoId(id, content)`；④ 广播；⑤ 返回 DTO | 显式事务（两表写） |
| `setStatus({id, completed})` | ① 取待办，不存在 → `ERR_NOT_FOUND_001`；② 目标状态 `done` → `completed_at=now`；`open` → `completed_at=NULL`；③ 更新 `status/completed_at/updated_at`；④ 广播；⑤ 返回 DTO（**不触碰周快照**，见 D7） | 单表更新；幂等（已是目标状态时仅刷新 updated_at） |
| `delete({id})` | ① 取待办，不存在 → `ERR_NOT_FOUND_001`；② 删除（FK 级联清快照项）；③ 广播；④ 返回 `{id,deleted:true}` | 单表删除 |
| `list({filter,date?,status?})` | `day` → `todo_date=date`；`open` → `status='open'`（不限日期）；`all` → 可选 `status` 过滤；按 `status ASC, created_at DESC` 排序 | 只读 |

**ReminderPayloadService.build(date)**

1. `todayNew = TodoRepository.listByDate(date)`（含已完成，勾选态展示）。
2. `openItems = TodoRepository.listOpenBefore(date)`（`status='open' AND todo_date<date`，按 `todo_date ASC, created_at ASC`）。
3. `isNonWorkday = HolidayService.isNonWorkday(date)`（供小窗展示与手动排查）。
4. 返回 `{date, todayNew, openItems, isNonWorkday}`；两组均空时渲染层显示“当前没有待办事项”。

**SummaryService**

| 方法 | 编排步骤 | 事务/错误 |
|---|---|---|
| `generate(weekStart, trigger)` | ① 校验 `weekStart` 为周一且 ≤ 本周一 → 否则 `ERR_VALIDATION_001`；② 计算 `weekEnd=weekStart+4`；③ 事务：`weekly_summary` 存在则更新 `generated_at/updated_at/generation_type`（**保留 note**），不存在则插入（note=''）；④ 删除旧 `weekly_summary_item` 并按当周 todo 重建快照（`todo_date∈[weekStart,weekEnd]`，状态取当前；排序：done 先按 `completed_at ASC`，open 按 `created_at ASC`）；⑤ 提交；⑥ 广播 `summary:changed`；⑦ 返回 DTO | 显式事务（主表+子表） |
| `get(weekStart)` | 主表 + 两组快照项；不存在返回 `null` | 只读 |
| `updateNote(weekStart, note)` | 校验 note 长度 ≤ 2000；主表不存在 → `ERR_NOT_FOUND_002`；更新 note/updated_at；广播 | 单表更新 |
| `list()` | 主表按 `week_start DESC`，聚合 done/open 计数 | 只读 |
| `buildCopyText(weekStart)` | 取汇总 → 按 D14 格式拼装 → `clipboard.writeText` → 返回 `{text,copied:true}` | 不存在 → `ERR_NOT_FOUND_002`；剪贴板异常 → `ERR_IO_001` |

**HolidayService**

- `isNonWorkday(date)`：读内存缓存 Set（启动加载 `holiday` 全年范围）→ `isWeekend || set.has(date)`。
- `importJson(text)`：`JSON.parse` → 结构校验（`version`、`years[].days[].date` 格式）→ 事务内 upsert → 刷新缓存与 `holiday_dataset_version`。
- `listYear(year)`：返回该年条目。

**SchedulerService**

- 启动：加载 `reminder_setting` 与幂等键 → `setInterval(tick, 20_000)` → 监听 `powerMonitor` 的 `resume`/`unlock-screen`。
- `tick()`：`now=本地时间` → `date=YYYY-MM-DD`、`hhmm=HH:mm`；遍历时点（11:30、16:30）→ 若 `enabled=1` 且 `now` 为工作日且 `!isNonWorkday(date)` 且幂等键不存在 → 事务写 `fired:date:hhmm` → `ReminderPayloadService.build` → `Notifier.show`。
- 周五 16:30：在提醒之后执行 `SummaryService.generate(本周一,'auto')`（`isNonWorkday` 为真则两者都跳过）。
- 幂等键清理：启动时删除日期早于 60 天前的 `fired:*`。

### 5.3 系统集成规格

| 能力 | 规格 | 失败处理 |
|---|---|---|
| 托盘 | 图标 + 菜单：打开主窗口 / 打开提醒小窗 / 手动生成当周汇总 / 开机自启（勾选态）/ 退出 | 图标资源缺失 → 记录日志，主窗口仍可打开 |
| 开机自启 | `setLoginItemSettings`；读取真实状态回显；首次运行默认开启 | 写注册表失败 → 返回 `ERR_IO_001`，界面开关回滚并提示 |
| 系统通知 | `new Notification({title, body})`；`show()`；`click` → 打开提醒小窗 | 通知不可用（系统策略）→ 日志记录 + 托盘气泡/直接打开小窗兜底 |
| 剪贴板 | `clipboard.writeText(text)` | 异常 → `ERR_IO_001`，界面提示“复制失败，可手动选中复制” |
| 单实例 | `requestSingleInstanceLock`；`second-instance` → 显示主窗口 | 获取锁失败 → 退出进程 |
| 关闭主窗口 | 非退出态 `hide()`；退出态放行 | — |

---

## 6. IPC 契约（新增接口：渲染层 ↔ 主进程）

> 调用方式：`window.desktop.invoke(channel, payload)`；返回统一信封 `{ok:true,data:T} | {ok:false,error:{code,message,details?}}`。全部为**新增接口**；`serviceCode` 为 N/A（进程内 IPC，无远程服务码）。
> 主→渲染事件：`desktop.on(event, cb)`，事件清单见 §6.3。

### 6.1 待办能力

| 通道（新增接口） | 用途 | 入参（字段/类型/必填） | 出参 | 错误码 |
|---|---|---|---|---|
| `todo:list` | 列表查询 | `filter: 'day'\|'open'\|'all'`（必填）；`date?: string`（`filter=day` 必填）；`status?: 'open'\|'done'`（`filter=all` 可选） | `TodoDTO[]` | `ERR_VALIDATION_001`、`ERR_DB_001` |
| `todo:create` | 新增待办 | `content: string`（必填，trim 后非空，≤500）；`todoDate?: string`（`YYYY-MM-DD`，缺省当天） | `TodoDTO` | `ERR_VALIDATION_002`、`ERR_VALIDATION_001`、`ERR_DB_001` |
| `todo:update` | 编辑文本 | `id: string`（必填）；`content: string`（必填，trim 后非空，≤500） | `TodoDTO` | `ERR_VALIDATION_002`、`ERR_NOT_FOUND_001`、`ERR_DB_001` |
| `todo:delete` | 删除待办 | `id: string`（必填） | `{id:string, deleted:true}` | `ERR_NOT_FOUND_001`、`ERR_DB_001` |
| `todo:setStatus` | 完成/取消完成 | `id: string`（必填）；`completed: boolean`（必填） | `TodoDTO` | `ERR_NOT_FOUND_001`、`ERR_DB_001` |

`TodoDTO`：`{id:string, content:string, status:'open'|'done', todoDate:string, createdAt:number, updatedAt:number, completedAt:number|null}`

### 6.2 提醒 / 汇总 / 设置 / 节假日能力

| 通道（新增接口） | 用途 | 入参（字段/类型/必填） | 出参 | 错误码 |
|---|---|---|---|---|
| `reminder:getPayload` | 小窗/托盘取提醒负载 | `date?: string`（缺省当天） | `{date:string, todayNew:TodoDTO[], openItems:TodoDTO[], isNonWorkday:boolean}` | `ERR_VALIDATION_001`、`ERR_DB_001` |
| `summary:get` | 取某周汇总 | `weekStart?: string`（缺省本周一） | `WeeklySummaryDTO \| null` | `ERR_VALIDATION_001`、`ERR_DB_001` |
| `summary:generateManual` | 手动生成/刷新当周汇总 | `weekStart?: string`（缺省本周一，仅允许周一且 ≤ 本周一） | `WeeklySummaryDTO` | `ERR_VALIDATION_001`、`ERR_DB_001` |
| `summary:updateNote` | 保存备注 | `weekStart: string`（必填）；`note: string`（必填，≤2000，可空串） | `WeeklySummaryDTO` | `ERR_NOT_FOUND_002`、`ERR_VALIDATION_001`、`ERR_DB_001` |
| `summary:list` | 历史汇总列表 | 无 | `SummaryMetaDTO[]` | `ERR_DB_001` |
| `summary:copy` | 生成并复制纯文本 | `weekStart: string`（必填） | `{text:string, copied:true}` | `ERR_NOT_FOUND_002`、`ERR_IO_001`、`ERR_DB_001` |
| `settings:get` | 读取设置与运行信息 | 无 | `{autoLaunch:boolean, remindersEnabled:boolean, appVersion:string, dbPath:string, holidayYears:number[]}` | `ERR_DB_001` |
| `settings:setAutoLaunch` | 开关开机自启 | `enabled: boolean`（必填） | `{enabled:boolean, effective:boolean}` | `ERR_IO_001`、`ERR_INTERNAL_001` |
| `settings:setRemindersEnabled` | 提醒总开关 | `enabled: boolean`（必填） | `{enabled:boolean}` | `ERR_DB_001` |
| `settings:quit` | 从设置页退出应用（等同托盘退出） | 无 | `{accepted:true}`（返回后异步 `app.quit()`） | `ERR_INTERNAL_001` |
| `holiday:list` | 查看某年节假日 | `year: number`（必填，2000–2100） | `{year:number, days:{date:string,name:string}[]}` | `ERR_VALIDATION_001`、`ERR_DB_001` |
| `holiday:import` | 导入节假日 JSON | `jsonText: string`（必填，≤1MB） | `{imported:number, years:number[]}` | `ERR_PARSE_001`、`ERR_VALIDATION_001`、`ERR_IO_001` |

`WeeklySummaryDTO`：`{id, weekStart, weekEnd, note, generationType:'auto'|'manual', generatedAt, updatedAt, completed: SummaryItemDTO[], unfinished: SummaryItemDTO[], counts:{completed:number, unfinished:number}}`
`SummaryItemDTO`：`{todoId, content, status, completedAt:number|null, sortOrder:number}`
`SummaryMetaDTO`：`{weekStart, weekEnd, generatedAt, generationType, notePreview:string, total:number, completedCount:number, unfinishedCount:number}`

### 6.3 主进程 → 渲染层事件

| 事件 | 触发 | 载荷 | 消费方 |
|---|---|---|---|
| `todo:changed` | 新增/编辑/删除/勾选后 | `{reason:'create'\|'update'\|'delete'\|'status', todoId?:string}` | 主窗口各页、提醒小窗 |
| `summary:changed` | 生成/刷新/备注保存后 | `{weekStart:string}` | 汇总页、历史页 |
| `reminder:open` | 通知点击 / 托盘“打开提醒小窗” | `{date:string}` | 提醒小窗（显示/聚焦） |

### 6.4 错误码表

| 错误码 | 含义 | 典型触发 | 前端表现 |
|---|---|---|---|
| `ERR_VALIDATION_001` | 字段格式/范围不合法 | 日期格式错误、note 超长、weekStart 非周一 | 就地提示具体字段 |
| `ERR_VALIDATION_002` | 待办内容为空 | 空白文本提交 | 输入框下方提示“待办内容不能为空” |
| `ERR_NOT_FOUND_001` | 待办不存在 | 并发删除后操作 | 提示“该待办已不存在”并刷新列表 |
| `ERR_NOT_FOUND_002` | 周汇总不存在 | 对未生成周复制/改备注 | 提示“该周汇总尚未生成” |
| `ERR_DB_001` | 数据库读写失败 | 磁盘满、库损坏 | Toast“保存失败，请重试”，保留输入 |
| `ERR_DB_002` | 数据库忙/被占用 | 写锁超时 | 自动重试 1 次，仍失败按 `ERR_DB_001` |
| `ERR_IO_001` | 文件/系统能力失败 | 写注册表、剪贴板、导入文件失败 | Toast 明确动作失败 |
| `ERR_PARSE_001` | JSON 解析/结构校验失败 | 节假日文件不合法 | 提示行号级错误摘要 |
| `ERR_INTERNAL_001` | 未分类异常 | 兜底 | Toast“操作失败”并写日志 |

---

## 7. 详细设计 — 渲染层（Vue 3 / `src/renderer/`）

### 7.1 路由与信息架构

| 路由 | 页面 | 核心内容 | 对应能力 |
|---|---|---|---|
| `#/today` | 今日待办（默认页） | 日期标题、快速新增、未完成/已完成分组、行内勾选/编辑/删除、空状态 | `todo:list(day)`、`todo:create`、`todo:setStatus`、`todo:update`、`todo:delete` |
| `#/todos` | 全部待办 | 日期选择器（默认今天）、状态筛选（全部/未完成/已完成）、补记日期输入、列表、空状态 | `todo:list(all/day)` |
| `#/summary` | 当周汇总 | 周范围、两组清单、备注编辑+保存、复制、手动生成（未生成时显示“尚未生成”+按钮） | `summary:get`、`summary:generateManual`、`summary:updateNote`、`summary:copy` |
| `#/history` | 历史周汇总 | 按周倒序列表（周范围/生成时间/来源/计数/备注摘要），点击进入查看 | `summary:list`、`summary:get` |
| `#/settings` | 设置 | 开机自启开关、提醒总开关、节假日年份与导入、数据位置、版本、退出应用 | `settings:*`、`holiday:*` |
| `#/reminder` | 提醒小窗（独立窗口） | 今日新增 + 历史未完成两组、勾选、关闭（不改状态） | `reminder:getPayload`、`todo:setStatus` |

主窗口布局：左侧导航（5 项）+ 内容区；窗口默认 1000×700、最小 860×600；关闭按钮拦截为隐藏。

### 7.2 页面交互要点

- **今日待办**：顶部输入框 Enter/按钮提交；提交前 trim 校验（前端轻校验，权威校验在主进程）；成功后清空输入并插入列表顶部；分组标题显示计数；无数据显示 `EmptyState`（“今天还没有待办，先记一条”）。
- **全部待办**：日期选择器切换 `todo:list(day,date)`；状态筛选切换 `todo:list(all,status)`；新增表单可改“所属日期”实现补记；筛选无结果显示空状态（不显示错误）。
- **周汇总**：加载时 `summary:get`；`null` → 空态 + “手动生成当周汇总”按钮；生成后渲染两组清单与计数；备注编辑+保存；复制按钮。若今天为周一且上一周汇总不存在，顶部显示**一次性可关闭提示**“上周汇总未生成，跨周后无法准确重建”，不自动生成、不生成假数据。
- **历史**：列表行显示 `weekStart ~ weekEnd`、生成时间、来源（自动/手动）、`已完成 N / 未完成 M`；点击行跳 `#/summary?weekStart=...`；空态“还没有历史周汇总”。
- **提醒小窗**：打开即 `reminder:getPayload`；两组列表带勾选框；勾选调用 `todo:setStatus` 并就地更新（失败回滚+Toast）；“今日新增”可含已完成项（勾选态）；“历史未完成”仅未完成项；底部“关闭”按钮仅关窗；无数据时显示“当前没有待办事项”。
- **设置**：开关为受控组件，先调主进程再用返回值回显（避免自启注册失败时界面假开启）；节假日区显示年份标签与条目数，导入用 `<input type="file" accept=".json">` + `FileReader` 读文本后调 `holiday:import`；“退出应用”二次确认后调主进程通道 `settings:quit`（§6.2，新增接口），返回后主进程异步退出。
- **跨窗口同步**：所有页面订阅 `todo:changed` / `summary:changed`，按当前筛选重新拉取；避免各自维护推测状态。

### 7.3 前端技术锁定

| 项 | 选择 | 说明 |
|---|---|---|
| 框架 | Vue 3.5.x + TypeScript 5.x | 主版本锁定，小版本 apply 落锁（TODO-002） |
| 路由 | vue-router 4.x，hash 模式 | `file://` 打包环境兼容 |
| UI 组件库 | 无（原生 SFC + CSS 变量） | 组件量小，避免体积与样式覆盖成本 |
| 状态 | 组合式 `reactive` store | `useTodos/useSummary/useSettings` |
| 日期工具 | 自研 `dateWeek.ts` 纯函数 | 周一起点、`YYYY-MM-DD` 格式化，单测覆盖 |

---

## 8. 关键时序

### 8.1 工作日 11:30/16:30 提醒 → 通知 → 小窗直勾

```mermaid
sequenceDiagram
    participant W as Windows 时钟
    participant S as SchedulerService(main)
    participant DB as SQLite
    participant N as 系统通知
    participant RW as 提醒小窗(renderer)
    participant IPC as IPC 层

    W->>S: 20s tick 命中 11:30/16:30
    S->>DB: 查 fired:<date>:<slot>
    alt 已存在或非工作日
        S-->>S: 跳过
    else 未触发
        S->>DB: 事务写入 fired 幂等键
        S->>DB: 查询今日新增 + 历史未完成
        S->>N: show(待办提醒)
        N->>S: click
        S->>RW: 创建/聚焦 #/reminder 并发送 reminder:open
        RW->>IPC: reminder:getPayload
        IPC->>DB: 查询
        DB-->>RW: 两组清单
        RW->>IPC: todo:setStatus(id, true)
        IPC->>DB: 更新 status/completed_at
        IPC-->>RW: TodoDTO
        IPC-->>RW: todo:changed 广播
    end
```

### 8.2 周五 16:30 自动生成周汇总

```mermaid
sequenceDiagram
    participant S as SchedulerService
    participant H as HolidayService
    participant SS as SummaryService
    participant DB as SQLite
    participant R as 主窗口

    S->>H: isNonWorkday(今日)
    alt 节假日/周末
        S-->>S: 跳过生成
    else 工作日周五
        S->>SS: generate(本周一, 'auto')
        SS->>DB: BEGIN
        SS->>DB: upsert weekly_summary(保留 note)
        SS->>DB: 删除旧 item + 重建当周快照
        SS->>DB: COMMIT
        SS-->>R: summary:changed
    end
```

### 8.3 手动生成/更新周汇总

```mermaid
sequenceDiagram
    participant U as 用户
    participant P as SummaryPage
    participant IPC as IPC
    participant SS as SummaryService
    participant DB as SQLite

    U->>P: 点击“手动生成当周汇总”
    P->>IPC: summary:generateManual(weekStart?)
    IPC->>SS: generate(weekStart, 'manual')
    SS->>DB: upsert + 快照重建（保留 note）
    DB-->>SS: 汇总
    SS-->>IPC: WeeklySummaryDTO
    IPC-->>P: DTO
    P-->>U: 展示两组清单
```

### 8.4 应用启动（自启）与调度恢复

```mermaid
sequenceDiagram
    participant OS as Windows 登录
    participant App as 主进程
    participant DB as SQLite
    participant SCH as SchedulerService

    OS->>App: 启动 --autostart
    App->>App: 单实例锁
    App->>DB: 打开库 + 迁移 + 加载缓存
    App->>App: 初始化托盘（主窗口隐藏）
    App->>SCH: start()
    SCH->>SCH: setInterval(20s) + powerMonitor 监听
    Note over SCH: 错过时点不补发；仅当前分钟命中才触发
```

---

## 9. 异常处理与边界

| 场景 | 主进程处理 | 前端表现 | 兜底 |
|---|---|---|---|
| 待办内容为空/纯空白 | 返回 `ERR_VALIDATION_002`，不落库 | 输入框下提示 | — |
| 所属日期非法（格式/不存在日期） | `ERR_VALIDATION_001` | 日期控件红框提示 | 默认回填今天 |
| 编辑/勾选/删除已不存在条目 | `ERR_NOT_FOUND_001` | Toast + 重新拉取列表 | — |
| 删除待办 | FK 级联删除历史快照项 | 列表与汇总同步消失 | 二次确认弹窗 |
| 周汇总未生成即复制/改备注 | `ERR_NOT_FOUND_002` | 提示并提供“手动生成”按钮 | — |
| 备注超长（>2000） | `ERR_VALIDATION_001` | textarea 计数提示 | 禁用保存 |
| 同分钟重复 tick | 幂等键存在 → 跳过 | 无感 | — |
| 通知系统不可用 | 记录日志，尝试直接打开小窗 | 小窗正常可操作 | 托盘菜单“打开提醒小窗” |
| 休眠恢复 | 不补发已错过时点 | 无感 | 手动生成汇总入口 |
| 系统时间被修改 | tick 自愈；仅命中当前分钟触发 | 无感 | — |
| SQLite 忙碌/磁盘满 | `ERR_DB_002` 重试 1 次，仍失败 `ERR_DB_001` | Toast，保留输入 | 日志 |
| 节假日 JSON 非法 | `ERR_PARSE_001`，不落库 | 展示错误摘要 | 保留原数据 |
| 开机自启写入失败 | `ERR_IO_001`，返回 effective=false | 开关回滚并提示 | 设置页可重试 |
| 主窗口关闭 | 隐藏到托盘 | 托盘仍可见 | 托盘“退出”才结束进程 |
| 第二实例启动 | 聚焦已有窗口后退出 | 无感 | — |
| 应用启动时库文件损坏 | 备份坏库为 `.corrupt-<ts>` 后重建空库（**不删原文件**） | 启动提示“数据文件异常，已重建” | 日志留痕 |

---

## 10. 非功能设计

| 维度 | 设计 |
|---|---|
| 性能 | 冷启动目标 ≤3s（Electron 基线）；列表查询走索引，单周待办量级 <10³；tick 仅 1 次时间比较/20s |
| 可靠性 | WAL + 显式事务 + 幂等键（至多一次）；单实例锁；优雅关闭时 `db.close()` |
| 数据规模 | 待办年增 <10⁴，周汇总 52 份/年，快照项 ≤ 当周待办数；无需分表/归档 |
| 安全 | 无网络请求；`contextIsolation/sandbox` 开启；CSP `default-src 'self'`；通道白名单；不记录待办内容到日志 |
| 隐私 | 数据仅存本机 userData；无遥测/无账号 |
| 可维护 | 主进程分层（IPC/Service/Repository/DB）；纯函数解耦日期与节假日；schema 版本化迁移 |
| 可测试 | 日期周计算、节假日判定、调度幂等、汇总快照为纯逻辑/可注入时钟，便于 Vitest 单测 |
| 交付 | NSIS per-user 安装；卸载不删除 userData 数据（需在安装器文档说明） |

---

## 11. Specs 覆盖对照（Requirement / Scenario 逐条）

> 列 `D-*` 为 §12 的实现义务编号；列“设计落点”为本文档章节。无“静默遗漏”。

### 11.1 todo-notes（5 Requirements / 12 Scenarios）

| Requirement | Scenario | 设计落点 | D-* |
|---|---|---|---|
| 新增待办条目 | 默认归属当天 | §5.2 TodoService.create；§7.2 今日页 | D-SVC-001、D-FE-002 |
| 新增待办条目 | 补记其他日期 | §5.2 create(todoDate)；§7.2 全部待办页 | D-SVC-001、D-FE-003 |
| 新增待办条目 | 空内容不创建 | §5.2 ①；§6.4 `ERR_VALIDATION_002` | D-SVC-001、D-IPC-002 |
| 完成状态切换 | 标记完成 | §5.2 setStatus；§5.1 completed_at | D-SVC-001、D-FE-002 |
| 完成状态切换 | 取消完成 | §5.2 setStatus（清 completed_at） | D-SVC-001、D-FE-002 |
| 编辑与删除 | 编辑文本（日期/状态不变） | §5.2 updateContent（同步快照文本） | D-SVC-001、D-DAO-002 |
| 编辑与删除 | 删除（不再出现在列表与汇总） | §5.2 delete + FK 级联 | D-DAO-001、D-DB-001 |
| 按日期与状态查看 | 按日期查看 | §6.1 `todo:list(filter=day)` | D-IPC-002、D-FE-003 |
| 按日期与状态查看 | 按状态筛选 | §6.1 `todo:list(filter=all,status)` | D-IPC-002、D-FE-003 |
| 按日期与状态查看 | 无数据空状态 | §7.2 EmptyState | D-FE-008 |
| 本地持久化 | 重启后数据保留 | §5.1 SQLite；D13 落点 | D-DB-001、D-DESK-001 |
| 本地持久化 | 断网可用 | §10 无网络请求 | D-CFG-001、D-SVC-001 |

### 11.2 workday-reminder（5 Requirements / 16 Scenarios）

| Requirement | Scenario | 设计落点 | D-* |
|---|---|---|---|
| 工作日定时提醒 | 中午 11:30 触发 | §5.2 SchedulerService；D3 | D-SVC-004、D-DESK-003 |
| 工作日定时提醒 | 下午 16:30 触发且不重复 | §5.2 幂等键；D3 | D-SVC-004、D-DAO-003 |
| 工作日定时提醒 | 周末不提醒 | §5.2 isNonWorkday（周末） | D-SVC-004、D-SVC-007 |
| 工作日定时提醒 | 法定节假日不提醒 | §5.2 holiday 判定；D6 | D-SVC-007、D-DB-004 |
| 提醒内容 | 两部分均有内容 | §5.2 ReminderPayloadService | D-SVC-003、D-FE-004 |
| 提醒内容 | 仅有历史未完成 | §5.2 两组独立构造 | D-SVC-003、D-FE-004 |
| 提醒内容 | 均无待办仍提示 | §5.2 空组提示；§7.2 小窗空态 | D-FE-004 |
| 通知与小窗直勾 | 小窗内标记完成 | §8.1 时序；§7.2 | D-DESK-003、D-FE-004、D-IPC-002 |
| 通知与小窗直勾 | 保持未完成 | §7.2 关闭不改状态 | D-FE-004 |
| 通知与小窗直勾 | 关闭小窗不改变状态 | §7.2（无关闭副作用） | D-FE-004 |
| 托盘常驻与自启 | 关闭主窗口后继续提醒 | §5.3 关闭即隐藏；D12 | D-DESK-001 |
| 托盘常驻与自启 | 托盘退出后不再提醒 | §5.3 退出即 `app.quit()`；D4 边界 | D-DESK-001、D-FE-007 |
| 托盘常驻与自启 | 自启开启 | §5.3 setLoginItemSettings；D4 | D-DESK-002 |
| 托盘常驻与自启 | 自启关闭 | §5.3；D4 | D-DESK-002、D-FE-007 |
| 错过提醒不补发 | 关机错过 | §5.2 只判定当前分钟；D3 | D-SVC-004 |
| 错过提醒不补发 | 恢复运行不补弹 | §5.2 powerMonitor 重置；D3 | D-SVC-004 |

### 11.3 weekly-summary（6 Requirements / 16 Scenarios）

| Requirement | Scenario | 设计落点 | D-* |
|---|---|---|---|
| 周五自动生成 | 周五 16:30 生成 | §5.2 SchedulerService + SummaryService；§8.2 | D-SVC-004、D-SVC-005 |
| 周五自动生成 | 周末事项不计入当周 | §5.2 取数 `todo_date∈[周一,周五]`；D8 | D-SVC-005 |
| 周五自动生成 | 节假日不自动生成 | §5.2 isNonWorkday 前置 | D-SVC-004、D-SVC-007 |
| 按完成状态分组 | 两组均有内容 | §5.1 item.status；§7.2 汇总页 | D-SVC-005、D-FE-005 |
| 按完成状态分组 | 仅一组有内容 | §7.2 空组展示 | D-FE-005、D-FE-008 |
| 按完成状态分组 | 当周无待办 | §5.2 仍生成空汇总 | D-SVC-005、D-FE-005 |
| 未完成跨周顺延 | 进入下周 | §5.2 openItems 查询；D9 | D-SVC-003、D-DAO-001 |
| 未完成跨周顺延 | 原周仍计未完成 | §5.1 快照冻结；D7/D8 | D-DB-001、D-SVC-005 |
| 备注与一键复制 | 补充并保存备注 | §5.2 updateNote；§7.2 | D-SVC-005、D-FE-005 |
| 备注与一键复制 | 一键复制 | §5.2 buildCopyText；D14 | D-SVC-006、D-IPC-004 |
| 备注与一键复制 | 备注为空时复制 | D14 省略备注段 | D-SVC-006 |
| 手动生成当周汇总 | 手动生成缺失汇总 | §5.2 generate(manual)；§8.3 | D-SVC-005、D-FE-005 |
| 手动生成当周汇总 | 手动更新已有汇总 | §5.2 upsert（保留 note）；D8 | D-SVC-005、D-DAO-002 |
| 历史周汇总 | 查看历史周汇总 | §7.2 历史页；§6.2 summary:list/get | D-FE-006、D-IPC-004 |
| 历史周汇总 | 复制历史周汇总 | §6.2 summary:copy | D-SVC-006、D-FE-006 |
| 历史周汇总 | 历史数据持续累积 | §10 不删除；§5.1 无清理任务 | D-DB-001、D-SVC-005 |

**覆盖结论**：3 个 spec 共 15 Requirements / 44 Scenarios 全部有设计落点与 D-* 承接；无静默省略、无偏离（见 §12 与 §15）。

---

## 12. 实现义务清单（D-*）

> Owner 约定：`weekly-report-notes[main]` = 主进程；`[renderer]` = 渲染层；`[infra]` = 工程/打包；`[test]` = 测试资产。Action：add / reuse-verify / config / test / deferred。

| ID | 来源 | 实现义务 | Owner | Action |
|---|---|---|---|---|
| D-DB-001 | §5.1 | SQLite schema v1（6 表 + 索引 + 外键 + WAL + 迁移入口） | [main] | add |
| D-DB-002 | §5.1、C14 | DDL 草案落盘 `sql/schema-v1.sql`（执行前需用户同意） | [infra] | add |
| D-DB-003 | §5.1 | 种子数据：reminder_setting 3 行、schema_version、默认 reminders_enabled=1 | [main] | add |
| D-DB-004 | D6 | holiday 表 + 内置 JSON 启动导入 + 版本判断 | [main] | add |
| D-DAO-001 | §5.2 | TodoRepository：insert/getById/listByDate/listOpenBefore/listByRange/listAll/updateContent/setStatus/delete | [main] | add |
| D-DAO-002 | §5.2、D7 | SummaryRepository：upsertMain/getByWeek/list/updateNote/replaceItems/syncItemContentByTodoId | [main] | add |
| D-DAO-003 | D3 | SettingRepository：get/set/delByPrefix（fired 键清理） | [main] | add |
| D-DAO-004 | D6 | HolidayRepository：isHoliday/listYear/upsertYear | [main] | add |
| D-SVC-001 | §5.2 | TodoService：create/updateContent/setStatus/delete/list（校验、事务、广播） | [main] | add |
| D-SVC-002 | D10 | dateWeek 纯函数：today/format/weekStartOf/monthly?/isWeekend/nextMonday | [main] | add |
| D-SVC-003 | D5、D9 | ReminderPayloadService：今日新增 + 历史未完成 + 非工作日标记 | [main] | add |
| D-SVC-004 | D3 | SchedulerService：20s tick、幂等键、powerMonitor 恢复、周五汇总触发 | [main] | add |
| D-SVC-005 | D7/D8 | SummaryService：generate/get/updateNote/list（快照重建、保留 note） | [main] | add |
| D-SVC-006 | D14 | SummaryCopyService：纯文本构建 + 剪贴板写入 | [main] | add |
| D-SVC-007 | D6 | HolidayService：isNonWorkday/importJson/listYear + 内存缓存 | [main] | add |
| D-DESK-001 | D12、D13 | 单实例锁、主窗口关闭隐藏、托盘菜单、退出流程、日志与数据目录 | [main] | add |
| D-DESK-002 | D4 | 开机自启读写（setLoginItemSettings）+ `--autostart` 启动分支 | [main] | add |
| D-DESK-003 | D5 | AppUserModelID、Notification 显示与 click → 小窗、通知不可用兜底 | [main] | add |
| D-DESK-004 | §6.3 | 事件广播器：todo:changed / summary:changed / reminder:open | [main] | add |
| D-IPC-001 | D11 | IPC 注册框架：通道白名单、入参校验、错误信封、错误码常量 | [main]+[renderer] | add |
| D-IPC-002 | §6.1 | 待办 5 通道 | [main]+[renderer] | add |
| D-IPC-003 | §6.2 | 提醒 1 通道 | [main]+[renderer] | add |
| D-IPC-004 | §6.2 | 汇总 5 通道 | [main]+[renderer] | add |
| D-IPC-005 | §6.2、§7.2 | 设置 4 通道（get/setAutoLaunch/setRemindersEnabled/quit） | [main]+[renderer] | add |
| D-IPC-006 | §6.2 | 节假日 2 通道（list/import） | [main]+[renderer] | add |
| D-FE-001 | §7.1 | 应用骨架：路由、布局、导航、窗口尺寸 | [renderer] | add |
| D-FE-002 | §7.2 | 今日待办页（新增/勾选/编辑/删除/空态） | [renderer] | add |
| D-FE-003 | §7.2 | 全部待办页（日期/状态筛选、补记日期、空态） | [renderer] | add |
| D-FE-004 | §7.2、§8.1 | 提醒小窗（两组、直勾、关闭无副作用、空态） | [renderer] | add |
| D-FE-005 | §7.2、§8.3 | 周汇总页（分组、备注、复制、手动生成、未生成空态） | [renderer] | add |
| D-FE-006 | §7.2 | 历史周汇总页（列表、跳转查看、复制） | [renderer] | add |
| D-FE-007 | §7.2 | 设置页（自启/提醒开关/节假日/数据位置/版本/退出） | [renderer] | add |
| D-FE-008 | §7.2、§6.4 | IPC 客户端封装、统一错误 Toast、空状态组件、跨窗口事件订阅 | [renderer] | add |
| D-CFG-001 | D1/D2 | 工程脚手架：electron-vite、TS、Vue、依赖与锁版本策略 | [infra] | add |
| D-CFG-002 | D2 | electron-builder NSIS 配置、appId/productName/图标、安装器产物 | [infra] | config |
| D-CFG-003 | D6、TODO-001 | 构建期节假日拉取脚本 + 首版数据（2026/2027）+ 年度更新流程 | [infra] | add |
| D-TEST-001 | §10 | 纯逻辑单测：dateWeek、HolidayService、Scheduler 幂等判定、Summary 快照 | [test] | test |
| D-TEST-002 | §5.2 | 服务层单测（mock repository）：TodoService/SummaryService 主流程+异常 | [test] | test |
| D-TEST-003 | §9 | 人工验证清单：托盘/通知/自启/休眠/打包安装 | [test] | test |
| D-TEST-004 | config rules.tasks | E2E 用例清单规范落盘 `.ai-sdd/artifacts/changes/weekly-todo-reminder/e2e/`（不写脚本、不自动执行） | [test] | add |
| D-DECISION-001 | D6 | 节假日方案（构建期拉取+内置+导入）已确认，作为决策记录 | — | none |
| D-DECISION-002 | D2/D10 | 依赖小版本在 apply 阶段 `npm view` 落锁【待确认】 | [infra] | deferred |

---

## 13. 可复用接口清单

- **后端复用接口**：无。工作区无既有代码（无 `package.json`/`src/`），全部为新增；不涉及 CSF/PSV/BSV 远程接口（N/A）。
- **前端 SDK / 工具复用**：无既有组件库/工具；日期计算、IPC 封装均为新增。
- **系统能力复用**：Windows 系统通知中心、系统托盘、系统剪贴板（由 Electron 提供封装），不改造操作系统行为。

---

## 14. 已澄清项 / 待确认项

### 14.1 已澄清项

| 问题 | 结论 | 来源 |
|---|---|---|
| 提醒是否含周末 | 仅工作日，周末+法定节假日跳过 | 补充需求澄清 #1、#10 |
| 提醒内容 | 今日新增 + 历史未完成 | 补充需求澄清 #2；workday-reminder R2 |
| 待办字段 | 文本+状态+所属日期（默认当天，可补记） | 补充需求澄清 #3；todo-notes R1 |
| 周口径 | 周一至周五 | 补充需求澄清 #4；weekly-summary R1 |
| 顺延呈现 | 原周计未完成、下周继续、接受重复 | 补充需求澄清 #5；weekly-summary R3 |
| 周汇总产出 | 页面 + 复制，不做 docx | 补充需求澄清 #6；proposal #8 |
| 错过兜底 | 不自动补，提供手动生成 | 补充需求澄清 #7；workday-reminder R5 |
| 历史保留 | 全量保留可回看 | 补充需求澄清 #8 |
| 提醒可靠性 | 托盘常驻 + 自启，错过不补 | 补充需求澄清 #9 |
| 备份导出 | 不提供 | 补充需求澄清 #11 |
| 删除与汇总关系 | 删除级联清快照项 | 本设计 D7（由 todo-notes R3 S2 推出） |
| 手动生成是否覆盖备注 | 保留用户备注，仅刷新清单 | 本设计 D8（由 weekly-summary R5 S2 推出） |

### 14.2 待确认项

| # | 问题 | 影响 | 建议确认人 | 现状 |
|---|---|---|---|---|
| TODO-001 | 法定节假日数据来源与年度维护责任人 | D6 定稿；D-CFG-003、D-SVC-007、D-FE-007 | 用户本人 | ✅ 已确认（2026-12-09）：构建期联网拉取 → 内置 JSON → 设置页导入；发版前跑脚本，用户可自行导入；缺失年显示横幅 |
| TODO-002 | 依赖小版本锁定（electron/electron-builder/electron-vite/vue/better-sqlite3/vitest） | 影响 D-CFG-001 的 `package.json` 与打包兼容性 | 编码阶段以 `npm view` 确认 | 主版本已定，小版本待 apply 核验（T0.3） |
| TODO-003 | 应用图标、产品名、安装器目录与是否需要代码签名 | 影响 D-CFG-002（SmartScreen 提示、品牌展示） | 用户本人 | ✅ 已确认：`com.weeklyreport.notes` / “周报便签” / 占位图标（后续可替换）；Win10 22H2+ 与 Win11 x64；不签名 + SmartScreen 说明 |
| TODO-004 | 节假日 JSON 首版覆盖年份 | 影响种子数据内容 | 用户本人 | ✅ 已确认：当年 + 次年（首版 2026、2027），由构建脚本生成 |

---

## 15. 风险与权衡

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | 关机/休眠错过提醒与汇总（已确认不补） | 漏提醒/漏汇总 | 托盘常驻+自启降低概率；汇总提供手动生成；界面明示边界 |
| R2 | 节假日数据未更新导致误提醒 | 节假日打扰、误生成汇总 | 构建期脚本每年更新 + 设置页导入 + 缺失年横幅；启动展示覆盖年份 |
| R3 | 跨周重复出现造成“同一事项两处见” | 用户观感 | 已确认接受；周汇总按周隔离，界面标注周范围 |
| R4 | 周一才想起周五汇总缺失，手动入口只覆盖“当周” | 上一周补录缺口 | 已确认接受限制；周一进入汇总页给一次性提示（不生成假数据）；不扩展状态历史 |
| R5 | 无代码签名，首次安装触发 SmartScreen | 安装体验 | 文档说明“更多信息→仍要运行”；后续可加签名（非本次范围） |
| R6 | Electron 体积与内存占用（常驻托盘） | 资源占用 | 单实例、隐藏窗口释放渲染进程资源（主窗口隐藏而非销毁）；空闲 tick 轻量 |
| R7 | better-sqlite3 原生模块在目标机安装失败 | 启动失败 | N-API 预编译覆盖 Windows x64；安装包内自带构建产物；启动失败写日志并弹错误窗 |
| R8 | 数据库文件损坏/磁盘满 | 数据不可用 | WAL + 事务；损坏时备份坏库并重建（不删原文件）；界面提示 |
| R9 | 通知被系统“专注助手”拦截 | 提醒不可见 | 托盘兜底入口；摘要状态在页面可见 |
| R10 | 用户误以为“托盘退出=关闭自启” | 下次开机仍自启 | 退出确认文案写明“仅本次退出，开机仍会自启” |
| R11 | 时区/夏令时（中国无夏令时） | 无 | 本地时间口径，不做 UTC 调度 |
| R12 | 手动生成与自动生成并发（同一分钟点按钮） | 写冲突 | `week_start UNIQUE` + 事务 upsert；`ERR_DB_002` 重试 |

---

## 16. 设计自检摘要

| 检查项 | 结论 |
|---|---|
| 上下文路由（design stage，backend+frontend-pc） | ✅ 已按 context-index 加载 change 专属、业务、数据、架构、checklist |
| 决策深度（理由+替代+拒绝+证据） | ✅ D1–D14 |
| 接口五要素（路径/serviceCode/入参/出参/错误码） | ✅ §6 全部 17 个通道；serviceCode 显式 N/A（本地 IPC） |
| 数据设计（字段/索引/约束/迁移） | ✅ §5.1 六表 + DDL 草案 + 迁移 |
| 时序图 | ✅ §8 四张 sequenceDiagram（提醒、自动汇总、手动汇总、启动恢复） |
| 异常与兜底 | ✅ §9（16 类场景） |
| Non-Goals | ✅ §2 |
| specs 覆盖（15 R / 44 S） | ✅ §11 逐条映射，无遗漏 |
| 待确认项 | ✅ §14.2：TODO-001/003/004 已闭环；仅 TODO-002（依赖小版本）留 apply 核验 |
| 图文一致 | ✅ 时序图节点在 §5/§6/§7 均有对等条目 |
| 与 specs 偏离 | 无行为偏离；仅补充“删除级联快照”“手动生成保留备注”两项实现口径，已在 §14.1 记录依据 |

---

> 下游交接：本设计为 tasks 的唯一设计来源；D-* 为 tasks 的 `Trace:` 锚点。编码不在本阶段执行。
