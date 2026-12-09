# 开发任务 — 周报便签（weekly-todo-reminder）

> 档位：Standard ｜ design-mode：direct
> 依据：`design.md`（唯一设计源）。任务按 `weekly-report-notes[main]`（主进程）/ `[renderer]`（渲染层）/ `[infra]`（工程与打包）/ `[test]`（测试资产）分层。
> 每个任务含 `Trace:` 指向 design 的 D-* 或章节；反向覆盖见文末「Trace 覆盖回查表」。
> 规则：DDL 只落盘不擅自执行；执行前必须征得用户同意。依赖顺序以 `依赖:` 字段为准。

---

## Phase 0：工程脚手架与依赖锁定（infra）

- [x] T0.1 初始化 electron-vite + TypeScript + Vue 3 工程
  - Trace: D-CFG-001
  - 操作: add
  - 依赖: 无
  - 文件: `package.json`、`electron.vite.config.ts`、`tsconfig.json`、`tsconfig.node.json`、`tsconfig.web.json`、`src/renderer/index.html`、`src/main/index.ts`（最小窗口）、`src/preload/index.ts`（空壳）
  - 编排:
    1. 建立 `src/main`、`src/preload`、`src/renderer`、`src/shared` 四个目录与三入口构建配置。
    2. 配置 `vue`、`@vitejs/plugin-vue`、`typescript`、`vue-tsc`、`vitest` 与 npm scripts：`dev` / `build` / `build:win` / `test`。
    3. 渲染层 `webPreferences` 固定 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`，CSP 写入 `default-src 'self'`。
  - 验收: `npm run dev` 打开空窗口无报错；`npm run test` 可启动（0 用例）；渲染层无法访问 `require`。

- [x] T0.2 配置 electron-builder 产出 Windows `.exe`
  - Trace: D-CFG-002
  - 操作: config
  - 依赖: T0.1
  - 文件: `electron-builder.yml`、`resources/icon.ico`（占位图标，最终图标见 T10.3 人工确认）
  - 编排:
    1. `appId=com.weeklyreport.notes`、`productName=周报便签`、`win.target=nsis`、`nsis.perMachine=false`、`nsis.oneClick=false`（允许选目录）。
    2. `files` 仅打包 `out/**`、`resources/**`；`asar=true`；`extraResources` 放置节假日 JSON（`resources/holidays/**`）。
    3. 产物命名 `周报便签-Setup-${version}.exe`，输出 `dist/`。
  - 验收: `npm run build:win` 在 `dist/` 生成安装 `.exe`；安装后可从开始菜单启动（安装验收见 T10.3）。

- [x] T0.3 依赖主/小版本锁定
  - Trace: D-DECISION-002
  - 操作: config
  - 依赖: 无（建议在 T0.1 落 `package.json` 前执行）
  - 文件: `package.json`
  - 编排:
    1. 执行 `npm view electron version`、`npm view electron-builder version`、`npm view electron-vite version`、`npm view vue version`、`npm view better-sqlite3 version`、`npm view vitest version`。
    2. 以实际稳定版落锁（`^` 锁主版本），并在 `package.json` 旁记录取证时间。
  - 验收: 六个依赖均可安装；`better-sqlite3` 安装后无需 `electron-rebuild` 即可在主进程 `require`（N-API 预编译）。
  - 备注: 若目标 Electron 主版本超出 better-sqlite3 预编译范围，暂停并回报（对应 design R7）。

---

## Phase 1：数据库层（main）

- [x] T1.1 DDL 脚本落盘（不执行）
  - Trace: D-DB-001、D-DB-002
  - 操作: add
  - 依赖: T0.1
  - 文件: `.ai-sdd/artifacts/changes/weekly-todo-reminder/sql/schema-v1.sql`
  - 编排:
    1. 按 design §5.1 生成 6 张表（`todo`、`weekly_summary`、`weekly_summary_item`、`reminder_setting`、`app_setting`、`holiday`）及全部索引、CHECK、FK。
    2. 文件头写明：目标库为运行期 `userData/data/weekly.db`，本脚本为交付记录与本地核对用。
  - 验收: 脚本可在空 SQLite 库中顺序执行成功（本地临时库验证，不触碰用户数据）；**不执行到用户库**。

- [x] T1.2 数据库打开、WAL 与迁移入口
  - Trace: D-DB-001
  - 操作: add
  - 依赖: T1.1
  - 文件: `src/main/db/index.ts`、`src/main/db/migrate.ts`、`src/main/db/schema.ts`
  - 编排:
    1. 计算 `app.getPath('userData')/data/weekly.db`，确保目录存在。
    2. 打开库：`journal_mode=WAL`、`foreign_keys=ON`、`busy_timeout=3000`。
    3. 读取 `app_setting.schema_version`，按版本顺序执行迁移（v1 建表）。
    4. 打开失败或完整性检查失败：把原库重命名为 `weekly.db.corrupt-<ts>` 后重建空库，并向渲染层返回启动告警。
  - 验收: 首次启动自动建表；重启后数据仍在；人为损坏库文件时原文件被保留且应用可启动。

- [x] T1.3 种子数据
  - Trace: D-DB-003
  - 操作: add
  - 依赖: T1.2
  - 文件: `src/main/db/seed.ts`
  - 编排:
    1. `reminder_setting` 插入 3 行：`reminder_1130`、`reminder_1630`、`summary_fri_1630`（已存在则跳过）。
    2. `app_setting` 写入 `schema_version=1`、`reminders_enabled=1`。
  - 验收: 首次启动后三行配置存在且 `enabled=1`；重复启动不重复插入。

- [x] T1.4 内置节假日资源与启动导入
  - Trace: D-DB-004
  - 操作: add
  - 依赖: T1.2、T10.1（数据确认）
  - 文件: `resources/holidays/holidays.json`、`src/main/db/importHolidays.ts`
  - 编排:
    1. 定义 JSON 结构 `{version:number, years:[{year:number, days:[{date:'YYYY-MM-DD', name:string}]}]}`。
    2. 启动时比较内置 `version` 与 `app_setting.holiday_dataset_version`，高则事务内 upsert 到 `holiday`（`source='builtin'`），并更新版本键。
    3. 结构非法时仅记日志，不阻断启动。
  - 验收: 首次启动后 `holiday` 有数据；升高内置版本后再次启动可增量更新；非法 JSON 不影响启动。
  - 备注: 首版年份与数据内容由 T10.1 生成（2026/2027）。

---

## Phase 2：共享类型与纯函数（main + shared）

- [x] T2.1 共享 DTO、IPC 信封与错误码
  - Trace: D-IPC-001
  - 操作: add
  - 依赖: T0.1
  - 文件: `src/shared/types.ts`、`src/shared/errors.ts`
  - 编排:
    1. 定义 design §6 的 `TodoDTO`、`WeeklySummaryDTO`、`SummaryItemDTO`、`SummaryMetaDTO`、`ReminderPayloadDTO`、`SettingsDTO`。
    2. 定义 `{ok:true,data}|{ok:false,error}` 信封与 design §6.4 的 9 个错误码常量及中文文案映射。
  - 验收: 主进程与渲染层同时引用无类型冲突；错误码集合与 design §6.4 完全一致（无增无减）。

- [x] T2.2 日期与周计算纯函数
  - Trace: D-SVC-002
  - 操作: add
  - 依赖: T2.1
  - 文件: `src/main/utils/dateWeek.ts`
  - 编排:
    1. 实现 `formatLocalDate(d)`、`today()`、`weekStartOf(d)`（周一）、`weekEndOf(weekStart)`（+4 天）、`isWeekend(d)`、`isMonday(str)`、`addDays(str,n)`。
    2. 所有输入输出统一 `YYYY-MM-DD` 本地日历字符串，禁止隐式 UTC 转换。
  - 验收: 跨月、跨年、闰年、周一/周日边界的用例通过（T9.1 覆盖）。

- [x] T2.3 日志与数据目录
  - Trace: D-DESK-001
  - 操作: add
  - 依赖: T0.1
  - 文件: `src/main/utils/logger.ts`
  - 编排:
    1. 写 `userData/logs/main-YYYYMMDD.log`，按天滚动、保留 7 天。
    2. 记录启动、DB、调度、IPC 错误；**不记录待办正文**。
  - 验收: 日志文件按天生成；错误可定位；检索不到待办内容。

---

## Phase 3：数据访问层（main）

- [x] T3.1 TodoRepository
  - Trace: D-DAO-001
  - 操作: add
  - 依赖: T1.2、T2.1
  - 文件: `src/main/repositories/todoRepository.ts`
  - 编排: 预编译语句实现 `insert`、`getById`、`listByDate`、`listOpenBefore`、`listByDateRange`、`listAll(status?)`、`updateContent`、`setStatus`、`delete`。
  - 验收: 每条 SQL 命中 design §5.1 索引；返回值映射为 `TodoDTO`；参数全部绑定，无字符串拼接。

- [x] T3.2 SummaryRepository
  - Trace: D-DAO-002
  - 操作: add
  - 依赖: T1.2、T2.1
  - 文件: `src/main/repositories/summaryRepository.ts`
  - 编排: `upsertMain`、`getByWeek`、`listMeta`、`updateNote`、`replaceItems`（先删后插）、`syncItemContentByTodoId`、`deleteItemsByTodoId`（FK 已级联则验证）。
  - 验收: `week_start` 唯一约束生效；`replaceItems` 在事务内与主表更新同批；快照项字段完整。

- [x] T3.3 SettingRepository
  - Trace: D-DAO-003
  - 操作: add
  - 依赖: T1.2、T2.1
  - 文件: `src/main/repositories/settingRepository.ts`
  - 编排: `get(key)`、`set(key,value)`、`deleteByPrefix('fired:')`（带日期比较，清理 60 天前）。
  - 验收: 键值读写幂等；前缀清理不误删非 fired 键。

- [x] T3.4 HolidayRepository
  - Trace: D-DAO-004
  - 操作: add
  - 依赖: T1.2、T2.1
  - 文件: `src/main/repositories/holidayRepository.ts`
  - 编排: `upsertYear(year,days,source)`（事务批量）、`listYear(year)`、`listAllDates()`。
  - 验收: 同一年重复导入结果一致（幂等）；按年查询返回排序后的日期。

---

## Phase 4：主进程服务层（main）

- [x] T4.1 TodoService
  - Trace: D-SVC-001
  - 操作: add
  - 依赖: T3.1、T2.2
  - 文件: `src/main/services/todoService.ts`
  - 编排:
    1. `create`：trim 校验（空→`ERR_VALIDATION_002`）→ 日期校验/默认今天 → 插入 → 广播 `todo:changed`。
    2. `updateContent`：校验 → 事务更新文本 + 同步所有周快照项文本 → 广播。
    3. `setStatus`：取数 → 置 `done/completed_at` 或 `open/NULL` → 更新 → 广播；**不写快照**。
    4. `delete`：取数 → 删除（级联清快照）→ 广播。
    5. `list`：`day/open/all` 三种查询。
  - 验收: 主流程 5 条 + 空内容/不存在/日期非法 3 类异常均返回 design §6.4 指定错误码；事务失败整体回滚。

- [x] T4.2 HolidayService
  - Trace: D-SVC-007
  - 操作: add
  - 依赖: T3.4、T1.4、T2.2
  - 文件: `src/main/services/holidayService.ts`
  - 编排:
    1. 启动加载 `holiday` 全部日期到内存 Set。
    2. `isNonWorkday(date) = isWeekend || set.has(date)`。
    3. `importJson(text)`：解析与结构校验（失败→`ERR_PARSE_001`）→ 事务 upsert（`source='import'`）→ 刷新缓存与版本键。
    4. `listYear(year)` 透传仓储。
  - 验收: 周末/节假日/工作日三类判定正确；导入后可立即影响判定；非法 JSON 不改变既有数据。

- [x] T4.3 ReminderPayloadService
  - Trace: D-SVC-003
  - 操作: add
  - 依赖: T3.1、T4.2
  - 文件: `src/main/services/reminderPayloadService.ts`
  - 编排:
    1. `todayNew = listByDate(today)`（含已完成）。
    2. `openItems = listOpenBefore(today)`（仅 `open`）。
    3. 附 `isNonWorkday` 标记，返回 `ReminderPayloadDTO`。
  - 验收: 三组场景（两部分均有/仅历史/均空）返回结构正确；已完成历史项不进入 `openItems`。

- [x] T4.4 SummaryService
  - Trace: D-SVC-005
  - 操作: add
  - 依赖: T3.2、T4.2、T2.2
  - 文件: `src/main/services/summaryService.ts`
  - 编排:
    1. `generate(weekStart, trigger)`：校验周一且 ≤ 本周一 → 计算 `weekEnd` → 事务：upsert 主表（**保留 note**）→ 删旧快照 → 按当周 todo 重建快照（done 按 `completed_at ASC`、open 按 `created_at ASC`）→ 提交 → 广播 `summary:changed`。
    2. `get(weekStart)`、`updateNote(weekStart,note)`（≤2000，不存在→`ERR_NOT_FOUND_002`）、`list()`。
  - 验收: 同周重复生成仍只有一行且 note 不变；两组计数与条目一致；空周生成空汇总；跨周状态冻结（本周完成不回写历史周）。

- [x] T4.5 SummaryCopyService
  - Trace: D-SVC-006
  - 操作: add
  - 依赖: T4.4
  - 文件: `src/main/services/summaryCopyService.ts`
  - 编排:
    1. 取该周汇总（不存在→`ERR_NOT_FOUND_002`）。
    2. 按 design D14 格式拼装（空组写“（无）”，空备注省略整个【备注】段）。
    3. `clipboard.writeText(text)`（异常→`ERR_IO_001`）。
  - 验收: 三种复制场景（两组/单组/空备注）文本与 design D14 完全一致；剪贴板内容可粘贴校验。

- [x] T4.6 SchedulerService
  - Trace: D-SVC-004
  - 操作: add
  - 依赖: T4.3、T4.4、T3.3、T2.2
  - 文件: `src/main/services/schedulerService.ts`
  - 编排:
    1. `start()`：读 `reminder_setting` → 20s `setInterval` → 监听 `powerMonitor` 的 `resume`/`unlock-screen` 重置基准。
    2. `tick()`：命中 11:30/16:30 且工作日且非节假日且幂等键不存在 → **事务先写** `fired:<date>:<slot>` → 构建负载 → 调通知器。
    3. 周五 16:30：提醒之后调 `SummaryService.generate(本周一,'auto')`（非工作日则两者跳过）。
    4. 启动时清理 60 天前 `fired:*`。
  - 验收: 同一分钟多次 tick 只触发一次；跨天可再次触发；周末/节假日不触发；恢复后不补发；周五 16:30 生成汇总一次。

- [x] T4.7 事件广播器
  - Trace: D-DESK-004
  - 操作: add
  - 依赖: T2.1
  - 文件: `src/main/system/eventBus.ts`
  - 编排: 统一 `broadcast(event,payload)` → 遍历所有 `BrowserWindow.webContents.send`；事件名与 design §6.3 一致。
  - 验收: 主窗口与提醒小窗都能收到事件；窗口已销毁时跳过不报错。

---

## Phase 5：IPC 接口层与预加载（main + renderer）

- [x] T5.1 IPC 注册框架、入参校验与错误信封
  - Trace: D-IPC-001
  - 操作: add
  - 依赖: T2.1、T4.1
  - 文件: `src/main/ipc/register.ts`、`src/main/ipc/validate.ts`、`src/main/ipc/error.ts`
  - 编排:
    1. 通道白名单常量表（与 design §6 一一对应），非白名单直接拒绝。
    2. 通用 `handle(channel, validator, fn)`：校验失败→`ERR_VALIDATION_001`；业务异常按错误码包装；未知异常→`ERR_INTERNAL_001` + 日志。
    3. 统一返回 `{ok,data}`/`{ok,error}`。
  - 验收: 非法入参不进入服务层；异常堆栈只进日志不进响应；白名单外通道调用失败。

- [x] T5.2 待办通道（5 个）
  - Trace: D-IPC-002
  - 操作: add
  - 依赖: T5.1、T4.1
  - 文件: `src/main/ipc/channels/todo.ts`
  - 编排: 注册 `todo:list`、`todo:create`、`todo:update`、`todo:delete`、`todo:setStatus`，按 design §6.1 的入参/出参/错误码实现。
  - 验收: 5 个通道行为与契约一致；`todo:list(day)` 缺 `date` 报校验错。

- [x] T5.3 提醒通道
  - Trace: D-IPC-003
  - 操作: add
  - 依赖: T5.1、T4.3
  - 文件: `src/main/ipc/channels/reminder.ts`
  - 编排: `reminder:getPayload`（缺省今天）。
  - 验收: 返回结构与 `ReminderPayloadDTO` 一致。

- [x] T5.4 汇总通道（5 个）
  - Trace: D-IPC-004
  - 操作: add
  - 依赖: T5.1、T4.4、T4.5
  - 文件: `src/main/ipc/channels/summary.ts`
  - 编排: `summary:get`、`summary:generateManual`、`summary:updateNote`、`summary:list`、`summary:copy`。
  - 验收: 未生成周返回 `null`；复制返回文本且已写入剪贴板；非法 `weekStart` 报校验错。

- [x] T5.5 设置与节假日通道（6 个）
  - Trace: D-IPC-005、D-IPC-006
  - 操作: add
  - 依赖: T5.1、T4.2、T3.3
  - 文件: `src/main/ipc/channels/settings.ts`、`src/main/ipc/channels/holiday.ts`
  - 编排: `settings:get`、`settings:setAutoLaunch`、`settings:setRemindersEnabled`、`settings:quit`、`holiday:list`、`holiday:import`。
  - 验收: 自启开关返回真实生效状态；`settings:quit` 先返回后异步退出；导入失败返回 `ERR_PARSE_001`。

- [x] T5.6 preload 白名单与类型化 API
  - Trace: D-IPC-001
  - 操作: add
  - 依赖: T5.2、T5.3、T5.4、T5.5
  - 文件: `src/preload/index.ts`、`src/renderer/env.d.ts`（`window.desktop` 类型）
  - 编排:
    1. `contextBridge.exposeInMainWorld('desktop',{invoke(channel,payload),on(event,cb),off(...)})`。
    2. 通道与事件名以常量导入，避免字符串散落。
  - 验收: 渲染层无法调用白名单外通道；类型提示覆盖全部 17 个通道与 3 个事件。

---

## Phase 6：系统集成与装配（main）

- [x] T6.1 主窗口、提醒小窗、单实例与关闭隐藏
  - Trace: D-DESK-001
  - 操作: add
  - 依赖: T0.1、T5.6
  - 文件: `src/main/windows/mainWindow.ts`、`src/main/windows/reminderWindow.ts`、`src/main/index.ts`
  - 编排:
    1. 单实例锁；第二实例聚焦主窗口后退出。
    2. 主窗口 `close` 在非退出态 `preventDefault+hide`；`isQuitting` 时放行。
    3. 提醒小窗：400×560、`alwaysOnTop`、`skipTaskbar`，hash `#/reminder`，复用同一 preload。
    4. `--autostart` 启动时主窗口不显示。
  - 验收: 关闭主窗口进程仍在；托盘/第二实例可唤回；退出后进程结束。

- [x] T6.2 托盘菜单
  - Trace: D-DESK-001
  - 操作: add
  - 依赖: T6.1
  - 文件: `src/main/system/tray.ts`
  - 编排: 菜单项：打开主窗口、打开提醒小窗、手动生成当周汇总、开机自启（勾选）、退出；退出前二次确认（`dialog`）。
  - 验收: 5 项均可用；勾选态与系统真实状态一致；退出后不再提醒。

- [x] T6.3 开机自启
  - Trace: D-DESK-002
  - 操作: add
  - 依赖: T6.1
  - 文件: `src/main/system/loginItem.ts`
  - 编排: `enable(flag)` 调 `app.setLoginItemSettings`；`status()` 读 `getLoginItemSettings().openAtLogin`；首次运行默认开启；失败返回 `ERR_IO_001`。
  - 验收: 开启后注册表 Run 项存在；关闭后消失；界面回显与系统一致。

- [x] T6.4 系统通知与通知兜底
  - Trace: D-DESK-003
  - 操作: add
  - 依赖: T6.1、T4.3
  - 文件: `src/main/system/notifier.ts`
  - 编排:
    1. 启动设置 `app.setAppUserModelId('com.weeklyreport.notes')`。
    2. `show(payload)`：标题“待办提醒”，正文含两组计数；`click` → 打开/聚焦提醒小窗并广播 `reminder:open`。
    3. `Notification.isSupported()` 为假或 `show` 异常 → 直接打开小窗兜底。
  - 验收: 点击通知打开小窗；通知不可用时不崩溃且小窗可达。

- [x] T6.5 主进程装配顺序
  - Trace: D-DESK-001
  - 操作: add
  - 依赖: T6.1、T6.2、T6.3、T6.4、T5.6、T4.6
  - 文件: `src/main/index.ts`
  - 编排: 单实例锁 → 打开 DB/迁移/种子/节假日导入 → 注册 IPC → 创建窗口/托盘 → 启动调度器 → `ready` 后按 `--autostart` 决定是否显示主窗口 → 退出钩子关闭 DB。
  - 验收: 冷启动无未捕获异常；退出时 DB 正常关闭；顺序调整不破坏依赖（调度启动前 DB 已就绪）。

---

## Phase 7：前端基础（renderer）

- [x] T7.1 路由、布局与导航
  - Trace: D-FE-001
  - 操作: add
  - 依赖: T0.1、T5.6
  - 文件: `src/renderer/router.ts`、`src/renderer/App.vue`、`src/renderer/components/AppLayout.vue`
  - 编排: hash 路由 6 条（`/today`、`/todos`、`/summary`、`/history`、`/settings`、`/reminder`）；主布局左侧导航 5 项；默认重定向 `/today`。
  - 验收: 路由跳转正常；打包后 `file://` 下可用；提醒小窗只渲染 `/reminder`。

- [x] T7.2 desktop API 封装与统一错误处理
  - Trace: D-FE-008
  - 操作: add
  - 依赖: T5.6、T2.1
  - 文件: `src/renderer/api/desktop.ts`、`src/renderer/components/ToastHost.vue`、`src/renderer/components/EmptyState.vue`
  - 编排:
    1. 对 17 个通道提供类型化函数；解包信封，失败抛 `AppError{code,message}`。
    2. `AppError` → 统一 Toast；`ERR_VALIDATION_*` 交给调用方就地提示。
    3. 事件订阅 helper（组件卸载时解绑）。
  - 验收: 任一通道失败都有可见提示且不产生未捕获异常；空状态组件可复用。

- [x] T7.3 组合式 stores
  - Trace: D-FE-008
  - 操作: add
  - 依赖: T7.2
  - 文件: `src/renderer/stores/useTodos.ts`、`useSummary.ts`、`useSettings.ts`
  - 编排: 维护列表/筛选/加载态；订阅 `todo:changed`、`summary:changed` 后按当前筛选重拉；提交操作先调用 API 再更新本地态。
  - 验收: 两窗口同时打开时，小窗勾选后主窗口列表即时刷新；无重复请求风暴（事件合并 100ms）。

---

## Phase 8：前端页面与小窗（renderer）

- [x] T8.1 今日待办页
  - Trace: D-FE-002
  - 操作: add
  - 依赖: T7.1、T7.3
  - 文件: `src/renderer/pages/TodayPage.vue`、`components/TodoInput.vue`、`components/TodoItem.vue`
  - 编排: 快速新增（Enter/按钮）、未完成/已完成分组与计数、行内勾选、编辑（行内或弹层）、删除二次确认、空状态。
  - 验收: 新增默认当天；空内容提示且不落库；勾选后立即变为已完成。

- [x] T8.2 全部待办页
  - Trace: D-FE-003
  - 操作: add
  - 依赖: T7.1、T7.3
  - 文件: `src/renderer/pages/TodosPage.vue`
  - 编排: 日期选择（默认今天）+ 状态筛选（全部/未完成/已完成）+ 补记日期新增；筛选无数据显示空状态。
  - 验收: 三种筛选结果与 `todo:list` 一致；补记日期后条目归属正确；空态无错误样式。

- [x] T8.3 周汇总页
  - Trace: D-FE-005
  - 操作: add
  - 依赖: T7.1、T7.3、T5.4
  - 文件: `src/renderer/pages/SummaryPage.vue`、`components/SummaryGroup.vue`
  - 编排: 加载 `summary:get`；`null` → 空态 + “手动生成当周汇总”；两组清单与计数；备注编辑+保存态；复制按钮 Toast；生成中禁用按钮。
  - 验收: 5 个汇总场景（两组/单组/空周/手动生成/手动更新）界面表现正确；备注保存后回看仍在；复制内容与剪贴板一致；周一且上周汇总缺失时显示一次性提示且不生成数据。

- [x] T8.4 历史周汇总页
  - Trace: D-FE-006
  - 操作: add
  - 依赖: T7.1、T7.3
  - 文件: `src/renderer/pages/HistoryPage.vue`
  - 编排: `summary:list` 倒序列表（周范围/生成时间/来源/计数/备注摘要）；点击跳 `#/summary?weekStart=`。
  - 验收: 历史可回看；跨多周后旧记录仍存在；再次复制可用。

- [x] T8.5 提醒小窗
  - Trace: D-FE-004
  - 操作: add
  - 依赖: T7.1、T7.3、T5.3
  - 文件: `src/renderer/pages/ReminderWindow.vue`
  - 编排: 打开即取负载；两组带勾选；“今日新增”含已完成（勾选态），“历史未完成”仅未完成；勾选调 `todo:setStatus` 并就地更新；关闭无副作用；均空显示“当前没有待办事项”。
  - 验收: 3 个交互场景（标记完成/保持未完成/直接关闭）状态与主窗口一致；失败回滚并提示。

- [x] T8.6 设置页
  - Trace: D-FE-007
  - 操作: add
  - 依赖: T7.1、T7.3、T5.5
  - 文件: `src/renderer/pages/SettingsPage.vue`
  - 编排: 自启开关（受控 + 真实状态回显）、提醒总开关、节假日年份/条目与 JSON 导入、数据库路径与版本展示、退出应用（二次确认）。
  - 验收: 开关失败时回滚并提示；导入成功刷新年份；退出后进程结束。

---

## Phase 9：测试与验证

- [x] T9.1 纯逻辑单元测试
  - Trace: D-TEST-001
  - 操作: test
  - 依赖: T2.2、T4.2、T4.4、T4.6
  - 文件: `tests/unit/dateWeek.spec.ts`、`holidayService.spec.ts`、`schedulerTick.spec.ts`、`summarySnapshot.spec.ts`
  - 编排:
    1. 日期：周一/周日、跨月、跨年、闰年、非法日期。
    2. 节假日：周末/节假日/工作日；导入幂等。
    3. 调度：命中/重复 tick/周末/节假日/恢复不补发（注入假时钟）。
    4. 汇总：两组分组、空周、跨周状态冻结、note 保留。
  - 验收: 用例覆盖主流程+边界+异常；`npm run test` 全绿；报告输出到 `.ai-sdd/artifacts/changes/weekly-todo-reminder/reports/weekly-report-notes/`。
  - 备注: 作为长期回归测试写入仓库 `tests/unit/`（绿地项目无既有测试目录；人工确认点：目录约定）。

- [x] T9.2 服务层 Mock 单元测试
  - Trace: D-TEST-002
  - 操作: test
  - 依赖: T4.1、T4.4
  - 文件: `tests/unit/todoService.spec.ts`、`summaryService.spec.ts`
  - 编排: mock repository，覆盖创建/编辑/勾选/删除、空内容、不存在、备注超长、事务失败回滚。
  - 验收: 每个服务方法至少 1 条正常 + 1 条异常；错误码与 design §6.4 一致。

- [x] T9.3 E2E 用例清单规范（只出清单，不写脚本）
  - Trace: D-TEST-004
  - 操作: add
  - 依赖: T8.6
  - 文件: `.ai-sdd/artifacts/changes/weekly-todo-reminder/e2e/README.md`、`e2e-cases.md`、`manual-validation.md`
  - 编排: 用例字段至少含：ID、用例名称、所属产品、所属模块、用例等级、用例类型、前提条件、用例步骤、预期结果、关联需求、自动化覆盖、是否 UI 用例、是否冒烟用例、创建/更新时间。覆盖：今日新增、提醒触发与小窗勾选、托盘退出、自启开关、周五汇总、手动生成、复制、历史回看、节假日跳过。
  - 验收: 清单可执行；**不生成 Playwright 脚本、不新增 E2E 执行任务**（除非用户另行要求）。

- [x] T9.4 人工验证清单
  - Trace: D-TEST-003
  - 操作: test
  - 依赖: T6.5、T8.6
  - 文件: `.ai-sdd/artifacts/changes/weekly-todo-reminder/test-cases/weekly-report-notes/manual-validation.md`
  - 编排: 覆盖托盘常驻、通知点击、托盘退出、开机自启开/关、休眠恢复不补发、周五汇总、手动生成、复制、多显示器、安装包。
  - 验收: 每项有前置条件/步骤/预期；可在 30 分钟内执行完一轮。

---

## Phase 10：人工确认与交付验证

- [x] T10.1 构建期节假日拉取脚本与首版数据（方案已确认）
  - Trace: D-CFG-003、D-DECISION-001
  - 操作: config
  - 依赖: 无（阻塞 T1.4 数据定稿）
  - 文件: `scripts/fetch-holidays.mjs`、`resources/holidays/holidays.json`
  - 编排:
    1. 脚本从公开镜像拉取 2026、2027 两个年度数据，剥离“调休上班”，输出 design D6 规定的 `{version, years[]}` 结构。
    2. 结构校验：日期格式、年份范围、去重、条目数 >0；校验失败退出码非 0 并打印原因。
    3. 生成 `holidays.json` 并人工抽查 2–3 个已知节假日；在 README 记录数据来源与执行命令。
  - 验收: 脚本可重复执行且结果稳定；JSON 可被 T1.4 启动导入消费；设置页可显示 2026/2027 覆盖年份。
  - 备注: 数据内容以国务院办公厅公告为准；用户仍可通过设置页导入更新（无需发版）。

- [x] T10.2 DDL 执行（需用户同意）
  - Trace: D-DB-002
  - 操作: config
  - 依赖: T1.1
  - 文件: `.ai-sdd/artifacts/changes/weekly-todo-reminder/sql/schema-v1.sql`
  - 编排: 仅在用户明确同意后，把脚本执行到本地 SQLite 工具库做核对；**禁止**对用户 `userData` 库执行（运行期由迁移自动建表）。
  - 验收: 执行前有用户确认记录；执行后表结构与应用迁移结果一致。

- [ ] T10.3 打包安装与端到端验收
  - Trace: D-CFG-002、D-TEST-003
  - 操作: test
  - 依赖: T0.2、T9.4、T10.1
  - 文件: `dist/周报便签-Setup-*.exe`
  - 编排: 在目标 Windows 机器安装 → 验证自启、托盘、通知、小窗、汇总、复制、退出；确认图标/产品名/appId（待确认项 TODO-003）。
  - 验收: design §11 的 10 条 proposal 验收标准全部有人工结论；失败项回到对应任务修复。

---

## Apply 证据（2026-12-09）

> 逐任务证据见 `.ai-sdd/artifacts/changes/weekly-todo-reminder/review-notes.md` 与 `reports/weekly-report-notes/unit-test-report.md`；此处汇总关键验收命令。

| 任务组 | 验收证据 |
|---|---|
| T0.3 依赖锁定 | `npm view` 取证：electron 45.6.2 / electron-builder 26.18.0 / electron-vite 6.0.0 / vue 3.5.47 / better-sqlite3 13.2.0 / vitest 5.1.2；Node 与 Electron 45.6.2 主进程均可直接 `require('better-sqlite3')`（N-API 10），无需 electron-rebuild |
| T0.1 工程脚手架 | `npm run dev` 启动成功，三入口构建通过；渲染层 sandbox/contextIsolation 开启 |
| T0.2 Windows 打包 | `npm run build:win` 退出码 0，产出 `dist/周报便签-Setup-0.1.0.exe` |
| T1.1 DDL | `sql/schema-v1.sql` 在临时内存库执行成功：6 表 5 索引，UNIQUE 与级联删除生效；**未执行到用户库**（T10.2 待同意） |
| T1.2–T1.4 数据库 | `npm run dev` 首次启动自动建表、种子 3 行、导入 62 条节假日；日志无 ERROR |
| T2.x–T5.x 服务与 IPC | `npm run typecheck` 退出码 0；17 通道与 design §6 一致 |
| T6.x 系统集成 | `npm run dev` 冷启动无未捕获异常；托盘/通知/自启/退出流程代码完成，系统级效果待 T10.3 人工验收 |
| T7.x–T8.x 前端 | `npm run build` 渲染层产物生成；UI 预览截图 6 页无 console 错误，并按原型返工 |
| T9.1 纯逻辑单测 | `npm run test`：dateWeek/holidayService/schedulerTick/summarySnapshot 共 17 例通过 |
| T9.2 服务层 Mock 单测 | `npm run test`：todoService/summaryService 共 12 例通过；合计 6 文件 29 例全绿 |
| T9.3 E2E 用例清单 | `e2e/README.md`、`e2e/e2e-cases.md`、`e2e/manual-validation.md` 已落盘；未生成脚本 |
| T9.4 人工验证清单 | `test-cases/weekly-report-notes/manual-validation.md` 已落盘，约 25–30 分钟一轮 |
| T10.1 节假日数据 | `node scripts/fetch-holidays.mjs`：version=20261209，2026=33 天 / 2027=29 天；抽查元旦/春节/国庆正确 |
| T10.2 DDL 执行 | 2026-12-09 用户确认后执行到本地工具库 `.ai-sdd/artifacts/changes/weekly-todo-reminder/db/t10.2-verify.db`；与运行期库只读对比：11 个对象（6 表 5 索引）完全一致、无 SQL 差异；未对 userData 库执行写操作 |
| T10.3 安装验收 | **未执行**：需在目标 Windows 机器安装并按人工清单验收 |

## Post-apply Follow-up（2026-12-09）

> 用户在 apply 完成后追加需求：移除提醒小窗、改 Windows 系统通知并点击打开主窗口；自绘无边框标题栏；移除侧栏提示；周汇总预览自动复制；装订尺按日查看；全部待办增加时间范围/自定义时间筛选；修复开机自启读写参数不一致。详见 `.ai-sdd/artifacts/changes/weekly-todo-reminder/review-notes.md` §7。T6.4/T8.5 的原提醒小窗实现已被该 follow-up 取代，design/specs 未同步，归档前需处理。

## 依赖顺序总览

```
T0.1 → T0.2
  └→ T1.1 → T1.2 → {T1.3, T1.4}
  └→ T2.1 → {T2.2, T2.3}
T1.2 + T2.1 → T3.1~T3.4
T3.1~T3.4 → T4.1~T4.7
T5.1 ← T2.1,T4.1；T5.2~T5.5 ← T5.1 + 对应服务；T5.6 ← T5.2~T5.5
T6.1 ← T0.1,T5.6；T6.2/T6.3/T6.4 ← T6.1；T6.5 ← T6.1~T6.4,T5.6,T4.6
T7.1 ← T0.1,T5.6；T7.2 ← T5.6,T2.1；T7.3 ← T7.2
T8.1~T8.6 ← T7.1,T7.3（T8.3 另需 T5.4，T8.5 另需 T5.3，T8.6 另需 T5.5）
T9.1 ← T2.2,T4.2,T4.4,T4.6；T9.2 ← T4.1,T4.4；T9.3 ← T8.6；T9.4 ← T6.5,T8.6
T10.1 阻塞 T1.4 定稿；T10.2 ← T1.1；T10.3 ← T0.2,T9.4,T10.1
```

> 并行建议：T1.x 与 T2.x 可并行；T3.x 完成后 T4.x 内部可按服务并行；T7.x/T8.x 可与 T6.x 并行；测试随服务完成滚动补充。

---

## Trace 覆盖回查表（D-* → 任务）

| D-* | 覆盖任务 |
|---|---|
| D-DB-001 | T1.1、T1.2 |
| D-DB-002 | T1.1、T10.2 |
| D-DB-003 | T1.3 |
| D-DB-004 | T1.4 |
| D-DAO-001 | T3.1 |
| D-DAO-002 | T3.2 |
| D-DAO-003 | T3.3 |
| D-DAO-004 | T3.4 |
| D-SVC-001 | T4.1 |
| D-SVC-002 | T2.2 |
| D-SVC-003 | T4.3 |
| D-SVC-004 | T4.6 |
| D-SVC-005 | T4.4 |
| D-SVC-006 | T4.5 |
| D-SVC-007 | T4.2 |
| D-DESK-001 | T2.3、T6.1、T6.2、T6.5 |
| D-DESK-002 | T6.3 |
| D-DESK-003 | T6.4 |
| D-DESK-004 | T4.7 |
| D-IPC-001 | T2.1、T5.1、T5.6 |
| D-IPC-002 | T5.2 |
| D-IPC-003 | T5.3 |
| D-IPC-004 | T5.4 |
| D-IPC-005 | T5.5 |
| D-IPC-006 | T5.5 |
| D-FE-001 | T7.1 |
| D-FE-002 | T8.1 |
| D-FE-003 | T8.2 |
| D-FE-004 | T8.5 |
| D-FE-005 | T8.3 |
| D-FE-006 | T8.4 |
| D-FE-007 | T8.6 |
| D-FE-008 | T7.2、T7.3 |
| D-CFG-001 | T0.1 |
| D-CFG-002 | T0.2、T10.3 |
| D-CFG-003 | T10.1 |
| D-TEST-001 | T9.1 |
| D-TEST-002 | T9.2 |
| D-TEST-003 | T9.4、T10.3 |
| D-TEST-004 | T9.3 |
| D-DECISION-001 | T10.1 |
| D-DECISION-002 | T0.3 |

**覆盖结论**：design §12 共 42 条 D-*，全部至少被 1 个任务覆盖；任务侧无无来源任务（任务均带 `Trace:`）；仅 D-DECISION-002（依赖小版本）为 `deferred`，在 T0.3 以 `npm view` 闭环；D-CFG-003 已转为确定性任务 T10.1；D-DECISION-001 为已确认决策记录（none），未生成实现任务。

---

## 自检

| 检查项 | 结论 |
|---|---|
| 任务粒度到文件/方法 | ✅ 每个任务列文件与编排步骤 |
| 分层拆分 | ✅ 工程/DB/共享/DAO/服务/IPC/系统集成/前端/测试/人工确认 |
| 依赖顺序 | ✅ 见「依赖顺序总览」 |
| 新增接口与契约对齐 | ✅ T5.x 与 design §6 的 17 个通道一一对应 |
| 测试覆盖主流程/规则/异常 | ✅ T9.1/T9.2；人工验证 T9.4 |
| E2E 只出清单不写脚本 | ✅ T9.3 |
| DDL 需用户同意 | ✅ T1.1 只落盘、T10.2 需同意 |
| Design 双向追踪 | ✅ 每任务有 Trace；回查表无空缺 |
| 待确认项未写成实现 | ✅ 节假日方案已确认并由 T10.1 生成数据；依赖版本在 T0.3 闭环 |
