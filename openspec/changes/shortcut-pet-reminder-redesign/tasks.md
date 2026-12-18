# 实现任务 — shortcut-pet-reminder-redesign

> 档位：Full ｜ design-mode：direct ｜ 变更：`shortcut-pet-reminder-redesign`
> 上游：[design.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/design.md) + [contracts.md](file:///d:/utils/周报便签/openspec/changes/shortcut-pet-reminder-redesign/contracts.md)
> 仓库：`weekly-report-notes`（`./`，fullstack；主进程/数据/调度标 `weekly-report-notes[BSV]`，渲染层标 `weekly-report-notes[frontend]`）
> 代码现实校准：2026-12-18 实读 `src/main/**`、`src/renderer/**`、`src/shared/**`、`tests/unit/*.spec.ts`、`electron-builder.yml`、`package.json`；本任务清单的文件路径、方法名与类型均与当前源码核对一致（见文末 Design Drift Report）。
> 每个任务均带 `Trace:`，指向 design 的实现义务 D-* 与 contracts 章节；反溯矩阵见文末。
> 任务形态规则：复用已有 → 验证；新增/修改 → 实现；无法确定 → 验证 + 条件实现；测试必须存在但不自动化 E2E。

---

## Phase 1：数据库层（`weekly-report-notes[BSV]`）

- [x] **T1** 在 `src/main/db/schema.ts` 保持 `SCHEMA_V1` 原文不变，新增 `export const SCHEMA_V2`（内容为 3 条 `ALTER TABLE reminder_setting ADD COLUMN ...` + `weekday_scope` 的 `CASE` 迁移 UPDATE + `kind='reminder'` 的 `fire_times` 回填 UPDATE，与 design §6.11 完全一致）；在 `src/main/db/migrate.ts` 的 `MIGRATIONS` 末尾追加 `SCHEMA_V2`，使 `schema_version` 递增到 `2`。
  - Trace: D-DB-01
  - Design 来源：design.md §3 D5/D11、§6.3.1、§6.11
  - 操作：modify
  - 文件：`src/main/db/schema.ts`、`src/main/db/migrate.ts`
  - 验收：全新库执行 v1→v2 后 `reminder_setting` 含全部 8 列；既有 v1 库仅执行 v2 且 `MON_FRI`/`FRI` 被改写、`kind='reminder'` 的 `fire_times` 回填为 `["<fire_time>"]`、`summary` 行 `fire_times='[]'`；`schema_version='2'`；重复启动不重复迁移；失败事务回滚保持 `schema_version='1'`。

- [x] **T2** 更新 `src/main/db/seed.ts`：`DEFAULT_REMINDERS` 为三行补齐 `fireTimes`（`["11:30"]`、`["16:30"]`、`[]`）、`startTime='00:00'`、`endTime='23:59'`、`weekdayScope`（`1,2,3,4,5`、`1,2,3,4,5`、`5`）；INSERT SQL 列清单扩展为 `(id, kind, fire_time, weekday_scope, enabled, fire_times, start_time, end_time)` 并保持 `INSERT OR IGNORE` 幂等。
  - Trace: D-DB-02
  - Design 来源：design.md §3 D5/D11、§6.3.1、§6.11
  - 操作：modify
  - 文件：`src/main/db/seed.ts`
  - 验收：全新库 seed 后三行值与 §6.11 默认表一致；已有库 seed 不覆盖用户已改规则/已删默认规则；周汇总行仍为 `summary_fri_1630` / `16:30` / `5`。

- [x] **T3** 将 DDL/迁移草案落盘到 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/sql/schema-v2.sql`（与 `SCHEMA_V2` 逐字一致），并在文件头注明：本迁移由 `migrate()` 在应用启动时自动执行；执行/发布前须征询用户同意并核对目标机器旧库版本；不生成真实 DB 配置模板/连接串。
  - Trace: D-DB-01
  - Design 来源：design.md §6.11；`project-profile.yaml paths.ddl_directory`
  - 操作：add
  - 文件：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/sql/schema-v2.sql`
  - 验收：文件存在且与 `SCHEMA_V2` 一致；含执行前征询用户同意的说明。

## Phase 2：共享契约与纯函数模块（`weekly-report-notes[BSV]` / `[frontend]` 共用）

- [x] **T4** 在 `src/shared/types.ts` 新增 `ReminderRuleDTO`、`ReminderRuleInput`；`SettingsDTO` 增加 `widgetShortcutRegistered: boolean`；`IpcContract` 增加 `'reminder:listRules'`、`'reminder:saveRule'`、`'reminder:deleteRule'`；`IPC_CHANNELS` 同步追加三通道（`APP_EVENTS` 不变）。
  - Trace: D-IPC-01
  - Design 来源：design.md §6.1、§6.6；contracts §2.1–§2.5、§4
  - 操作：modify
  - 文件：`src/shared/types.ts`
  - 验收：`vue-tsc`/`tsc` 类型检查通过；preload 白名单经 `IPC_CHANNELS` 派生自动放行三通道；`ReminderRuleDTO` 字段与 contracts §2.3 一致。

- [x] **T5** 新建 `src/shared/reminderRule.ts`：实现 `HHMM_PATTERN`、`MAX_FIRE_TIMES=24`、`WEEKDAY_LABELS`、`DEFAULT_WEEKDAYS=[1,2,3,4,5]`、`DEFAULT_TIME_RANGE={startTime:'00:00',endTime:'23:59'}`；纯函数 `isValidHhmm`、`validateReminderRuleInput(input)`（返回 `{ok:true, value: 规范化输入} | {ok:false, message}`；规则：星期非空且 1–7 唯一、HH:mm 格式、`endTime > startTime`、fireTimes 每项格式合法且不重复且 ≤24、允许空数组、enabled 布尔；错误文案与 contracts §2.4 表一致）、`serializeWeekdays`、`parseWeekdayScope`（兼容 `MON_FRI`→1-5、`FRI`→5、数字 CSV）、`parseFireTimes`（JSON 数组容错，返回校验后的升序唯一数组）、`isTimeWithinRange(time,start,end)`（闭区间）。
  - Trace: D-UI-01
  - Design 来源：design.md §3 D8、§6.1、§6.3.4；contracts §2.4、§4
  - 操作：add
  - 文件：`src/shared/reminderRule.ts`
  - 验收：所有导出函数为纯函数、无 Node/Electron 依赖（渲染层可安全引用）；提示文案与 contracts §2.4 一致；空星期/格式非法/结束≤开始/重复时点/超 24 个均返回 `ok:false`。

- [x] **T6** 新建 `src/shared/shortcut.ts`（`DEFAULT_WIDGET_SHORTCUT='CommandOrControl+Alt+W'`）；在 `src/shared/petView.ts` 保留既有函数并新增 `resolvePetVisual(hasOpen: boolean): { variant: 'active' | 'idle'; statusText: string }`（active: “有未完成待办”; idle: “没有未完成待办”）。
  - Trace: D-UI-01、D-UI-05
  - Design 来源：design.md §6.1、§6.4.3；contracts §4、§5
  - 操作: add / modify
  - 文件：`src/shared/shortcut.ts`、`src/shared/petView.ts`
  - 验收：默认快捷键仅此一处常量；`resolvePetVisual` 纯函数，active/idle 文案与设计一致。

- [x] **T7** 改造 `src/main/services/schedulerLogic.ts`：按 design §6.3.4 重写 `ReminderSlot` 与 `TickPlan`，新增/调整 `parseWeekdayScope`、`serializeWeekdays`（复用 shared 实现或在此 re-export）、`parseFireTimes`、`isTimeWithinRange`、`planTick({now, slots, isHoliday, remindersEnabled, hasFired})`：实现星期多选、闭区间时段、时点多选、`!isHoliday` 一票否决、`ruleKey=fired:<date>:<time>:<ruleId>` 与 `legacyKey=fired:<date>:<time>` 双检查、多规则同时点聚合成 `reminderKeys/reminderRuleIds`、周汇总固定 `weekday 5 + isFriday + fireTimes包含time + !isHoliday + summaryKey`。
  - Trace: D-SCH-01
  - Design 来源：design.md §3 D7、§6.3.4；contracts §2.12、§3.2、§7-7
  - 操作：modify
  - 文件：`src/main/services/schedulerLogic.ts`
  - 验收：函数均为纯函数；保留“仅当前分钟命中、错过不补发”语义；旧输入字段 `isNonWorkday/fireTime` 不再被引用（同步更新调用方与测试）；空 `fireTimes`、停用规则、非所选星期、节假日、时段外、旧键已消费均不触发；多规则同命中时返回全部未消费键且 `planTick` 本身不负责通知次数。

## Phase 3：主进程数据访问与服务层（`weekly-report-notes[BSV]`）

- [x] **T8** 扩展 `src/main/repositories/settingRepository.ts`：`ReminderSettingRow` 增加 `fire_times/start_time/end_time`；新增 prepared statements 与方法 `listReminderRuleRows()`、`getReminderSetting(id)`、`insertReminderRule(row)`、`updateReminderRule(row)`、`deleteReminderRule(id)`（SQL 约束 `kind='reminder'`）；`listReminderSettings()` 保留（列已含新列）；`deleteFiredBefore` SQL 保持不变。
  - Trace: D-DAO-01
  - Design 来源：design.md §6.3.2、§6.11；contracts §2.12、§3.1、§3.2
  - 操作：modify
  - 文件：`src/main/repositories/settingRepository.ts`
  - 验收：insert/update/delete 只作用于 `kind='reminder'`；更新/删除不存在返回 0；`listReminderRuleRows` 按 `fire_time ASC, id ASC`；清理 SQL 对 `fired:YYYY-MM-DD:HH:mm:ruleId` 生效（`substr(key,7,10)` 取到日期）。

- [x] **T9** 在 `src/main/services/holidayService.ts` 新增 `isLegalHoliday(date: string): boolean { return this.holidaySet.has(date) }`；保留 `isNonWorkday` 原实现与语义供其他调用方使用。
  - Trace: D-SVC-01
  - Design 来源：design.md §3 D7、§6.3.5
  - 操作：modify
  - 文件：`src/main/services/holidayService.ts`
  - 验收：`isLegalHoliday('2026-10-01')===true`、普通周六 `isLegalHoliday===false` 而 `isNonWorkday===true`（周末非节假日）；导入节假日 JSON 后 `refresh()` 结果同步。

- [x] **T10** 新建 `src/main/services/reminderRuleService.ts`：实现 `ReminderRuleService` 的 `list()`、`save(input)`、`delete({id})`：调用 `validateReminderRuleInput` 并规范化（weekdays 升序、fireTimes 升序去重），失败抛 `AppError(ERROR_CODES.VALIDATION_001, message)`；`save` 有 `id` 时校验存在且 `kind='reminder'`（否则 `AppError(ERROR_CODES.NOT_FOUND_001, '提醒规则不存在')`）并 `updateReminderRule`，无 `id` 用 `randomUUID()` 并 `insertReminderRule`；写旧列 `fire_time = fireTimes[0] ?? ''`、`fire_times = JSON.stringify(fireTimes)`、`weekday_scope = serializeWeekdays(weekdays)`、`enabled = input.enabled ? 1 : 0`；`delete` 受影响 0 行抛 `ERR_NOT_FOUND_001`。
  - Trace: D-SVC-02
  - Design 来源：design.md §3 D6/D7/D8、§6.3.3；contracts §2.3–§2.5、§7-6
  - 操作：add
  - 文件：`src/main/services/reminderRuleService.ts`
  - 验收：列表只含 `kind='reminder'`；保存空 `fireTimes` 被允许且不触发；旧 `fire_time` 镜像为 `fireTimes[0] ?? ''`；不触碰 `summary_fri_1630`；重复时点/空星期/时段非法均返回校验消息。

- [x] **T11** 修改 `src/main/services/schedulerService.ts` 的 `tick()`：按 design §6.3.5 将 `listReminderSettings()` 行映射为新的 `ReminderSlot[]`（summary 用 `[row.fire_time]`，reminder 用 `parseFireTimes(row.fire_times)`；`weekdays=parseWeekdayScope(row.weekday_scope)`；`startTime/endTime` 取列）；调用 `holidays.isLegalHoliday(formatLocalDate(now))` 作为 `isHoliday`；`plan.fireReminder` 时逐条写入 `plan.reminderKeys` 后仅调用一次 `notify(payloads.build(plan.date))`；`plan.fireSummary` 复用既有逻辑；异常 `onError` 沿用；清理 `deleteFiredBefore` 保持。
  - Trace: D-SCH-02
  - Design 来源：design.md §3 D7、§6.3.5；contracts §3.2、§7-7
  - 操作：modify
  - 文件：`src/main/services/schedulerService.ts`
  - 验收：`SchedulerService` 不再把周末当通用拦截（周末提醒是否触发由规则星期决定，但法定节假日仍拦截）；多规则同时命中只调用一次 `notify`；提醒总开关关闭时两者均不触发；`resume/unlock-screen` 仍仅在当前分钟命中时触发。

## Phase 4：主进程 IPC、快捷键管理与窗口控制（`weekly-report-notes[BSV]`）

- [x] **T12** 在 `src/main/ipc/validate.ts` 新增 `validateSaveReminderRule(payload)`（对象校验形状：`id?` 字符串≤100、`weekdays` 数字数组、`startTime/endTime` 字符串、`fireTimes` 字符串数组、`enabled` 布尔；类型不符抛 `ERR_VALIDATION_001`）、`validateDeleteReminderRule(payload)`（`id` 必填字符串≤100）；保留既有校验器；`validateWidgetShortcut` 保持允许空串。
  - Trace: D-IPC-02
  - Design 来源：design.md §6.3.3；contracts §2.4、§2.5
  - 操作：modify
  - 文件：`src/main/ipc/validate.ts`
  - 验收：类型错误/缺失字段均抛 `ERR_VALIDATION_001`；形状正确但业务规则非法交由服务层共享校验返回具体文案。

- [x] **T13** 扩展 `src/main/ipc/channels/reminder.ts`：`ReminderChannelDeps` 增加 `rules: ReminderRuleService`；注册 `reminder:listRules`（`validateNoInput`）、`reminder:saveRule`（`validateSaveReminderRule`）、`reminder:deleteRule`（`validateDeleteReminderRule`）；在 `src/main/ipc/register.ts` 的 `IpcDependencies` 增加 `reminderRules` 并在 `registerReminderChannels` 注入 `rules: deps.reminderRules`；在 `src/main/index.ts` 构造 `ReminderRuleService(settingRepo)` 传入 `registerIpc`。
  - Trace: D-IPC-02
  - Design 来源：design.md §6.3.3、§6.2.3；contracts §2.3–§2.5
  - 操作：modify
  - 文件：`src/main/ipc/channels/reminder.ts`、`src/main/ipc/register.ts`、`src/main/index.ts`
  - 验收：三个新通道可经 `window.desktop.invoke` 调用；`IPC_CHANNELS` 白名单与 `IpcContract` 类型匹配；不改变既有 `reminder:get`/`reminder:open`。

- [x] **T14** 新建 `src/main/system/widgetShortcut.ts`：按 design §6.2.1 实现 `WidgetShortcutManager`（`init`/`apply`/`getConfigured`/`isRegistered`/`getActive`）；`apply` 严格实现“先注册新键、失败保留旧键且不写配置；成功后注销旧键并持久化；空串清除；相同键短路”；`init` 启动注册失败记 warn 且 `active=null`、不改写配置；`configured` 缺省 `DEFAULT_WIDGET_SHORTCUT`，`''` 视为已清除。
  - Trace: D-SHK-01
  - Design 来源：design.md §3 D1、§6.2.1；contracts §2.2、§2.12、§7-1
  - 操作：add
  - 文件：`src/main/system/widgetShortcut.ts`、`src/shared/shortcut.ts`
  - 验收：可注入假 `register/unregister/settings`；失败路径不调用 `unregister(old)`；成功路径先 `register(new)` 后 `unregister(old)`；清除后 `getConfigured()===''`、`isRegistered()===true`；启动配置非空且注册失败时 `isRegistered()===false`。

- [x] **T15** 改造 `src/main/index.ts`：移除内联快捷键注册变量与 `applyWidgetShortcut`；在 `widgetWindow` 创建后构造 `WidgetShortcutManager`（绑定 `globalShortcut.register/unregister`、`settingRepo`、`onTrigger: () => widgetWindow.toggleForm()`）并调用 `init()`；`getSettings` 返回 `widgetShortcut: manager.getConfigured()`、`widgetShortcutRegistered: manager.isRegistered()`；`setWidgetShortcut: (accelerator) => manager.apply(accelerator)`；`will-quit` 的 `globalShortcut.unregisterAll()` 保留。
  - Trace: D-SHK-02、D-SHK-01
  - Design 来源：design.md §6.2.3；contracts §2.1、§2.2
  - 操作：modify
  - 文件：`src/main/index.ts`
  - 验收：`settings:get` 返回新字段且语义正确；清除后配置存 `''`；`will-quit` 仍释放热键；启动日志保留注册失败警告。

- [x] **T16** 修改 `src/main/windows/widgetWindow.ts` 的置顶与焦点路径（D3）：`browserWindow()` 创建时 `alwaysOnTop` 计算改为 `pet || state.pinned`，创建后按需 `setAlwaysOnTop(true,'screen-saver')`；`applyFormGeometry()` 宠物分支 `setAlwaysOnTop(true,'screen-saver')`（替换 `false`）；`setForm('pet')` 分支同样恒 `screen-saver`；`show(focus)` 在 `form==='pet'` 时忽略 `focus` 强制 `showInactive()`；`applyState` 中 `visible:true` 对宠物走 `showInactive()`；`restoreOnStartup()` 保持 `form='pet'` + `show(false)` 路径得到宠物置顶不抢焦点；删除“浮标态恒非置顶”过时注释。
  - Trace: D-WIN-03、D-WIN-04
  - Design 来源：design.md §3 D3、§6.2.2；contracts §2.6、§2.7、§7-3
  - 操作：modify
  - 文件：`src/main/windows/widgetWindow.ts`
  - 验收：宠物创建/显示/恢复/从卡片切回后 `setAlwaysOnTop(true,'screen-saver')` 被调用；宠物任何路径不调用 `focus()`；`skipTaskbar:true` 保持；`persist()` 不写 `form`/`summonedTop`。

- [x] **T17** 修改 `src/main/windows/widgetWindow.ts` 的快捷键唤出与 `pinned` 解耦（D2/D3）：新增内存字段 `private summonedTop = false`；`setForm(form, opts?: {forceTop?: boolean; focus?: boolean})`：pet 分支清 `summonedTop=false`，card 分支按 `opts.forceTop || state.pinned || summonedTop` 设置置顶（true→`screen-saver`，false→`normal`），`opts.forceTop` 置 `summonedTop=true`，收尾按 `opts.focus` 选择 `show()+focus()` 或 `showInactive()`；新增私有 `activateCard()`；重写 `toggleForm()` 三态（隐藏→`activateCard()`；可见 pet→`setForm('card',{forceTop:true,focus:true})`；可见 card→`setForm('pet')`）；`applyState({pinned})` 仅卡片态生效并清 `summonedTop=false`、按 `state.pinned` 设置置顶；`hide()` 清 `summonedTop=false`；`widget:setForm` 通道调用 `setForm(form)` 保持默认不强制置顶/不聚焦。
  - Trace: D-WIN-01、D-WIN-02
  - Design 来源：design.md §3 D2/D3、§6.2.2 行为矩阵；contracts §2.6、§2.7、§7-2
  - 操作：modify
  - 文件：`src/main/windows/widgetWindow.ts`
  - 验收：隐藏态/宠物态 `toggleForm()` 后为 `card`、置顶 `screen-saver`、调用 `focus()`；卡片态 `toggleForm()` 后为 `pet`、`showInactive()`；卡片未 `pinned` 时快捷键唤出仍置顶；唤出后手动取消固定 `pinned=false` 切回 `normal`；隐藏再经快捷键唤出再次置顶；`widget_state` 持久化宽度不被切换污染（既有 `switching` 守卫保持）。

## Phase 5：渲染层 API 与状态（`weekly-report-notes[frontend]`）

- [x] **T18** 修改 `src/renderer/api/desktop.ts`：新增 `listReminderRules()`、`saveReminderRule(input: ReminderRuleInput)`、`deleteReminderRule(id: string)` 三个封装；既有 `getSettings`/`setWidgetShortcut`/`setForm`/`setWidgetState` 签名保持；不修改 preload（白名单由 `IPC_CHANNELS` 派生）。
  - Trace: D-UI-04
  - Design 来源：design.md §6.4.2；contracts §6.1
  - 操作：modify
  - 文件：`src/renderer/api/desktop.ts`
  - 验收：类型与 `IpcContract` 对齐；`tsc` 通过；三方法分别调 `reminder:listRules`/`reminder:saveRule`/`reminder:deleteRule`。

- [x] **T19** 修改 `src/renderer/stores/useSettings.ts`：state 增加 `reminderRules: ReminderRuleDTO[]`、`savingRule: boolean`、`ruleError: string | null`；`load()` 并行加载设置与规则（规则加载失败不阻断其余设置展示）；新增 `loadReminderRules()`、`saveReminderRule(input)`（捕获 `AppError` 返回 `{ok:false,message}`；成功刷新列表）、`deleteReminderRule(id)`（成功 toast 并刷新）；`setWidgetShortcut` 失败用返回 `accelerator` 回写 `settings.widgetShortcut` 并设置 `widgetShortcutRegistered=false`，成功同步为返回 `accelerator`/`true`；初始 `load` 后 `widgetShortcutRegistered` 取自 `SettingsDTO`。
  - Trace: D-UI-04
  - Design 来源：design.md §6.4.2；contracts §6.2
  - 操作：modify
  - 文件：`src/renderer/stores/useSettings.ts`
  - 验收：加载/保存/删除/启停后列表状态正确；校验错误不乱弹 Toast（`reportError` 对 `ERR_VALIDATION_001` 静默，由返回 message 内联展示）；失败后 `settings` 展示回旧值。

## Phase 6：前端页面与组件（`weekly-report-notes[frontend]`）

- [x] **T20** 修改 `src/renderer/pages/SettingsPage.vue` 快捷键区：展示当前 `shortcutLabel`（空显示“未设置”）与未生效内联提示（`widgetShortcut` 非空且 `!widgetShortcutRegistered` 时）；新增“恢复默认”按钮（`widgetShortcut !== DEFAULT_WIDGET_SHORTCUT || !widgetShortcutRegistered` 时显示），点击调用 `store.setWidgetShortcut(DEFAULT_WIDGET_SHORTCUT)`；录制无效组合时显示内联格式提示“快捷键必须包含至少一个修饰键（Ctrl / Alt / Shift / Win）”且保持录制态；更新引导文案与副标题（隐藏/宠物态按快捷键展开置顶聚焦，卡片态收起）；清除后显示“未设置”与说明；引入 `DEFAULT_WIDGET_SHORTCUT` 自 `src/shared/shortcut.ts`。
  - Trace: D-UI-02
  - Design 来源：design.md §3 D1、§6.4.1；contracts §6.3、§6.4
  - 操作：modify
  - 文件：`src/renderer/pages/SettingsPage.vue`
  - 验收：全部快捷键场景（展示/录制/ESC/非法提示/失败保留/恢复默认/清除）在 UI 上有明确表现；无硬编码默认快捷键字面量。

- [x] **T21** 新建 `src/renderer/components/ReminderRulesSection.vue` 与 `src/renderer/components/ReminderRuleEditor.vue`；在 `SettingsPage.vue` 的“启动与提醒”后新增“待办提醒规则”分组挂载 `ReminderRulesSection`；移除原静态“提醒时间 11:30/16:30”行并更新设置页 intro 文案（待办提醒可配置；周五汇总口径固定）。规则列表展示星期/时段/时点/启停开关/编辑/删除；新增/编辑打开编辑器；保存前调用共享 `validateReminderRuleInput` 内联报错；删除 `window.confirm`；启停调用 `saveReminderRule`；空列表显示空态；保留全局“待办提醒”总开关、节假日导入、周汇总固定说明等既有区域。
  - Trace: D-UI-03
  - Design 来源：design.md §3 D8、§6.4.2；contracts §6.3、§6.4、§7-6
  - 操作：add / modify
  - 文件：`src/renderer/components/ReminderRulesSection.vue`、`src/renderer/components/ReminderRuleEditor.vue`、`src/renderer/pages/SettingsPage.vue`
  - 验收：新增/编辑/启停/删除均可完成；未选星期/格式非法/结束≤开始/时点重复/超过 24 个被阻止并显示明确提示且原规则不变；允许保存空时点规则并提示将不触发；新增默认值符合 design §3 D8。

- [x] **T22** 新建 `src/renderer/components/PetMascot.vue`：按 design §6.4.3 绘制自绘原创内联 SVG（白色便签小精灵、黑色手写风表情、胸前 `todo`、右下状态点），接收 `hasOpen/hovered/pressed`（可选 `count` 角标）；使用 `resolvePetVisual(hasOpen)` 驱动 `active/idle` 样式与状态点；实现 hover 轻量动画（上浮/手摆/眨眼）与按压反馈，`prefers-reduced-motion` 降级；文件头注释原创声明；无外部 URL/图片/字体。
  - Trace: D-UI-05
  - Design 来源：design.md §3 D4、§6.4.3；contracts §6.3、§7-10
  - 操作：add
  - 文件：`src/renderer/components/PetMascot.vue`
  - 验收：56×56 内完整显示、无裁切；有/无未完成状态肉眼可区分；hover/按压有可见反馈；不改变待办数据；无网络资源。

- [x] **T23** 修改 `src/renderer/PetView.vue`：用 `PetMascot` 替换现有 `todo` 字样 + 圆点结构；`openCount` 由 `api.listTodos({filter:'open'})` 的 `length` 更新并订阅 `todo:changed`；增加 `hovered`/`pressing` 状态传入 `PetMascot`；保留 `createPetPointerTracker`（4px 阈值、拖拽节流写 `api.setWidgetState`、抬起补最终位置、单击 `api.setForm('card')`）与键盘 Enter/Space 展开；更新根 `aria-label`。
  - Trace: D-UI-05
  - Design 来源：design.md §3 D4、§6.4.3；contracts §6.3、§6.4
  - 操作：modify
  - 文件：`src/renderer/PetView.vue`
  - 验收：拖拽不展开、单击展开、位置持久化与既有行为一致；状态随 `todo:changed` 实时更新；指针捕获与节流逻辑不退化。

## Phase 7：资源、图标与文档（`weekly-report-notes[BSV]` + 静态资源）

- [x] **T24** 新建 `resources/icon.svg`（512×512：白色圆角底、黑色手写体 `todo` 矢量路径、右下灰色圆点）与 `resources/icon-small.svg`（≤32px 简化版：更粗笔画、更大字幅、圆点缩小）；两个文件头部含 XML 注释注明自绘原创与用途；不依赖系统字体/外链。
  - Trace: D-RES-01
  - Design 来源：design.md §3 D9、§5、§6.5；contracts §5、§7-9
  - 操作：add
  - 文件：`resources/icon.svg`、`resources/icon-small.svg`
  - 验收：两 SVG 合法可渲染；16×16 下 `todo` 轮廓仍可辨识；风格与原型方向一致（白底/黑手写体/灰点）。

- [x] **T25** 新建 `scripts/build-icon.mjs`（使用既有 `electron` 离屏渲染 SVG → PNG 16/24/32/48/64/128/256，≤32 选 `icon-small.svg`，其余 `icon.svg`；手工按 ICO 容器格式写入 PNG 帧到 `resources/icon.ico`；输出各尺寸字节数摘要；不访问网络）；在 `package.json` 增加 `"build:icon": "electron scripts/build-icon.mjs"`；运行生成并替换 `resources/icon.ico`。若离屏渲染在当前环境失败，按 design §6.5 回退方案处理并在任务完成记录中说明，不得静默产出缺尺寸 ICO。
  - Trace: D-RES-01
  - Design 来源：design.md §3 D9、§5、§6.5；contracts §5、§7-9
  - 操作：add / config
  - 文件：`scripts/build-icon.mjs`、`package.json`、`resources/icon.ico`
  - 验收：`resources/icon.ico` 存在且包含 7 个尺寸（可写校验脚本或运行输出确认）；不新增 npm 依赖（除既有 electron）；构建/运行期无新增网络请求。

- [x] **T26** 修改 `src/main/utils/resources.ts` 新增 `appIconImage()`（`nativeImage.createFromPath(resourcePath('icon.ico'))`）；修改 `src/main/windows/mainWindow.ts` 的 `new BrowserWindow({..., icon: appIconImage()})`；修改 `src/main/system/tray.ts` 复用 `appIconImage()` 并保留空图兜底；核对 `electron-builder.yml` 的 `win.icon`/`extraResources`/`files` 与本地打包配置无需改动（如实际构建发现遗漏则按最小改动修正并记录）。
  - Trace: D-RES-02
  - Design 来源：design.md §3 D10、§6.4.4；contracts §5、§7-9
  - 操作：modify / reuse-verify
  - 文件：`src/main/utils/resources.ts`、`src/main/windows/mainWindow.ts`、`src/main/system/tray.ts`、`electron-builder.yml`
  - 验收：开发态与打包态主窗口/任务栏/托盘均显示新图标；`nativeImage` 在资源缺失时不抛异常；`electron-builder.yml` 仍引用 `resources/icon.ico` 并拷入 `resources/icon.ico`。

- [x] **T27** 新建 `resources/ASSETS-LICENSE.md`：记录 `icon.svg`/`icon-small.svg`/`icon.ico` 与 `PetMascot.vue` 内联 SVG 的来源（自绘原创）、许可（随项目 UNLICENSED 自有资产，可随应用分发）、日期 2026-12-18；明确未使用奶龙、DeepSeek 二创等第三方角色；声明全部本地打包零网络。
  - Trace: D-DOC-01
  - Design 来源：design.md §3 D4、§6.5；contracts §5、§7-10
  - 操作：add
  - 文件：`resources/ASSETS-LICENSE.md`
  - 验收：文件存在且包含来源/许可/无第三方 IP/本地打包声明；与 `desktop-pet` 合规 Scenario 对应。

## Phase 8：测试与验证

- [x] **T28** 更新/新增单元测试（`tests/unit/`，`weekly-report-notes[BSV]`）：`schedulerTick.spec.ts` 按新 `ReminderSlot`/`planTick` 重写并覆盖：默认 11:30 命中与幂等、分钟不命中不补发、周日/周六自定义星期非节假日触发、周末未选不触发、法定节假日（即使选中）不触发、时间段外/端点（09:00、18:00）判定、空 fireTimes 不触发、停用规则不触发、多规则同时点聚合 `reminderKeys`、旧键 `fired:date:time` 已消费抑制、周五 16:30 汇总固定且幂等、提醒总开关关闭不触发；新增 `reminderRule.spec.ts` 覆盖共享校验全部分支、`parseWeekdayScope` 旧值/CSV、`parseFireTimes` 脏数据容错、`schema v2` 迁移 SQL（用临时 better-sqlite3 内存库或等价 harness 验证 v1→v2 数据回填与 seed 默认值）、`SettingRepository` 规则 CRUD（insert/update/delete/排序/kind 约束/deleteFiredBefore 新键清理）。同时验证 `HolidayService.isLegalHoliday` 新增分支。
  - Trace: D-TEST-01、D-DB-01、D-DB-02、D-DAO-01、D-SVC-01、D-SVC-02、D-SCH-01、D-SCH-02
  - Design 来源：design.md §3 D12、§6.3、§6.11；contracts §3
  - 操作：test
  - 文件：`tests/unit/schedulerTick.spec.ts`、`tests/unit/reminderRule.spec.ts`、`tests/unit/holidayService.spec.ts`（如需）
  - 长期回归沉淀说明：本仓库既有单测位于 `tests/unit/` 且 `vitest.config.ts` 已配置 `include: ['tests/**/*.spec.ts']`，本次更新/新增属长期回归套件，不落入 `test-sources/`；人工确认点：确认测试文件位于仓库 `tests/unit/` 而非一次性 artifacts 目录。
  - 验收：`npm test` 全部通过；覆盖主流程、规则校验、异常路径、迁移兼容。

- [x] **T29** 更新 `tests/unit/widgetWindow.spec.ts` 并新增 `tests/unit/widgetShortcut.spec.ts`（`weekly-report-notes[BSV]`）：扩展 Fake `BrowserWindow` 记录 `alwaysOnTop` 调用参数（含 level）、`focus()` 次数、`show`/`showInactive`；覆盖：启动/显示/从卡片切回/恢复后宠物 `setAlwaysOnTop(true,'screen-saver')` 且不 `focus()`；隐藏态快捷键 `toggleForm()` → `card` + `screen-saver` + `focus` 调用；宠物态快捷键 → `card` + 置顶 + `focus`；卡片态快捷键 → `pet` + 置顶 + `showInactive`；`pinned=false` 卡片被快捷键唤出仍置顶；唤出后手动取消固定切 `normal`；隐藏/收起重置 `summonedTop`；`switching` 守卫与宽度不污染回归保留；`WidgetShortcutManager`：先注册新键失败保留旧键、成功再注销旧键、空串清除、同键短路、启动注册失败 `isRegistered()===false`、恢复默认走 `apply(DEFAULT)`。
  - Trace: D-TEST-02、D-WIN-01、D-WIN-02、D-WIN-03、D-WIN-04、D-SHK-01、D-SHK-02
  - Design 来源：design.md §3 D1/D2/D3/D12、§6.2；contracts §2.2、§2.6、§2.7
  - 操作：test
  - 文件：`tests/unit/widgetWindow.spec.ts`、`tests/unit/widgetShortcut.spec.ts`
  - 长期回归沉淀说明同 T28（仓库 `tests/unit` 既有套件；人工确认点同 T28）。
  - 验收：所有新增断言通过；覆盖诊断报告 V8 建议断言（`screen-saver`、`focus`、隐藏态目标为 `card`）。

- [x] **T30** 更新 `tests/unit/petView.spec.ts`（`weekly-report-notes[frontend]`）：保留既有 `hasOpenTodos` 与 `createPetPointerTracker` 用例；新增 `resolvePetVisual` active/idle 用例。并落盘人工验证清单到 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/test-cases/weekly-report-notes/manual-validation.md`，覆盖：快捷键录制/ESC/非法组合提示/冲突保留旧键/恢复默认/清除/重启保持；快捷键三态及未固定卡片仍置顶聚焦；宠物恒置顶且不抢焦点、不占任务栏、Win+D/最小化恢复；宠物拖拽/点击区分与位置恢复；规则列表 CRUD/启停/删除/校验；默认规则不重复不漏；周六 10:00 与 09:00–18:00 边界、节假日不触发、错过不补发；图标多尺寸与 100%/125%/150%/200% 缩放、安装包/快捷方式/托盘/窗口图标；离线零网络（断网运行）、许可文件存在。
  - Trace: D-TEST-03、D-UI-05
  - Design 来源：design.md §3 D12、§6.4.3、§6.12；contracts §6.4、§7-12
  - 操作：test
  - 文件：`tests/unit/petView.spec.ts`、`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/test-cases/weekly-report-notes/manual-validation.md`
  - 验收：单测通过；人工清单覆盖 4 个 capability 的全部验收标准并可逐项勾选；不自动化 E2E。

- [x] **T31** 生成 E2E 用例清单规范到 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/e2e/e2e-cases.md`（仅清单，不生成/不执行 E2E 脚本），字段至少含：ID、用例名称、所属产品、所属模块、用例等级、用例类型、前提条件、用例步骤、预期结果、关联需求、自动化覆盖、是否 UI 用例、是否冒烟用例、创建/更新时间；用例覆盖四个 capability 的核心用户流程与异常路径。
  - Trace: D-E2E-01
  - Design 来源：design.md §3 D12；`openspec/config.yaml` tasks E2E 规则；`project-profile.yaml paths.e2e_directory`
  - 操作：add
  - 文件：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/e2e/e2e-cases.md`
  - 验收：清单字段齐全、落盘路径正确（change 级目录、不写死前端仓库 docs/testing/e2e/）；不新增自动化 E2E 执行任务/脚本。

- [x] **T32** 执行验证并生成测试报告：运行 `npm test`、`npm run typecheck`、`npm run build`（必要时 `npm run build:icon`、`npm run build:win` 视环境）；将结果写入 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/reports/weekly-report-notes/unit-test-report.md`（命令、通过/失败数、失败原因与修复、类型检查结果、构建结果）；若 `build:win` 环境不可用，明确记录未执行原因与人工待验证项，不得伪造结果。
  - Trace: D-TEST-01、D-TEST-02、D-TEST-03
  - Design 来源：design.md §3 D12；contracts §7-12；`project-profile.yaml paths.test_report_directory`
  - 操作：test
  - 文件：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/reports/weekly-report-notes/unit-test-report.md`
  - 验收：报告与实际命令输出一致；所有可运行项通过；不可运行项显式记录且列入人工验证。

- [ ] **T33** 完成人工验收并记录待确认闭环：按 T30 人工验证清单逐项执行，记录到 `.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/reports/weekly-report-notes/manual-acceptance-notes.md`，重点记录 PU-1（Windows 全屏独占应用与 `screen-saver` 表现）、PU-2（logo/宠物造型美术认可）、PU-3（125%/150%/200% DPI 观感）、PU-4/PU-5（空时点规则保留与删除确认文案）；离线测试确认运行期零网络；未通过项给出回退/修正方案，不静默通过。
  - Trace: D-DEC-01
  - Design 来源：design.md §6.15；contracts §9
  - 操作：test
  - 文件：`.ai-sdd/artifacts/changes/shortcut-pet-reminder-redesign/reports/weekly-report-notes/manual-acceptance-notes.md`
  - 验收：验收记录包含每项结果与证据（观察结论/截图/命令）；PU-1~PU-5 状态明确（通过/接受/待用户确认）。

---

## Design Trace Matrix（任务 → 设计义务反溯）

| Task | Trace（D-*） | 设计依据（design / contracts） |
|---|---|---|
| T1 | D-DB-01 | §3 D5/D11、§6.3.1、§6.11；contracts §3.1 |
| T2 | D-DB-02 | §3 D5/D11、§6.3.1、§6.11；contracts §3.1 |
| T3 | D-DB-01 | §6.11；contracts §3.1、§7-4 |
| T4 | D-IPC-01 | §6.1、§6.6；contracts §2.1–§2.5、§4 |
| T5 | D-UI-01 | §3 D8、§6.1；contracts §2.4、§4、§7-6 |
| T6 | D-UI-01、D-UI-05 | §6.1、§6.4.3；contracts §4、§5 |
| T7 | D-SCH-01 | §3 D7、§6.3.4；contracts §2.12、§3.2、§7-7 |
| T8 | D-DAO-01 | §6.3.2、§6.11；contracts §2.12、§3.1/§3.2 |
| T9 | D-SVC-01 | §3 D7、§6.3.5；contracts §2.12 |
| T10 | D-SVC-02 | §3 D6/D7/D8、§6.3.3；contracts §2.3–§2.5 |
| T11 | D-SCH-02 | §3 D7、§6.3.5；contracts §3.2、§7-7 |
| T12 | D-IPC-02 | §6.3.3；contracts §2.4、§2.5 |
| T13 | D-IPC-02 | §6.3.3、§6.2.3；contracts §2.3–§2.5 |
| T14 | D-SHK-01 | §3 D1、§6.2.1；contracts §2.2、§2.12、§7-1 |
| T15 | D-SHK-02、D-SHK-01 | §6.2.3；contracts §2.1、§2.2 |
| T16 | D-WIN-03、D-WIN-04 | §3 D3、§6.2.2；contracts §2.6、§2.7、§7-3 |
| T17 | D-WIN-01、D-WIN-02 | §3 D2/D3、§6.2.2；contracts §2.6、§2.7、§7-2 |
| T18 | D-UI-04 | §6.4.2；contracts §6.1 |
| T19 | D-UI-04 | §6.4.2；contracts §6.2 |
| T20 | D-UI-02 | §3 D1、§6.4.1；contracts §6.3、§6.4 |
| T21 | D-UI-03 | §3 D8、§6.4.2；contracts §6.3、§6.4、§7-6 |
| T22 | D-UI-05 | §3 D4、§6.4.3；contracts §6.3、§7-10 |
| T23 | D-UI-05 | §3 D4、§6.4.3；contracts §6.3、§6.4 |
| T24 | D-RES-01 | §3 D9、§5、§6.5；contracts §5、§7-9 |
| T25 | D-RES-01 | §3 D9、§5、§6.5；contracts §5、§7-9 |
| T26 | D-RES-02 | §3 D10、§6.4.4；contracts §5、§7-9 |
| T27 | D-DOC-01 | §3 D4、§6.5；contracts §5、§7-10 |
| T28 | D-TEST-01、D-DB-01、D-DB-02、D-DAO-01、D-SVC-01、D-SVC-02、D-SCH-01、D-SCH-02 | §3 D12、§6.3、§6.11；contracts §3 |
| T29 | D-TEST-02、D-WIN-01、D-WIN-02、D-WIN-03、D-WIN-04、D-SHK-01、D-SHK-02 | §3 D1/D2/D3/D12、§6.2；contracts §2.2、§2.6、§2.7 |
| T30 | D-TEST-03、D-UI-05 | §3 D12、§6.4.3、§6.12；contracts §6.4、§7-12 |
| T31 | D-E2E-01 | §3 D12；contracts §7-12 |
| T32 | D-TEST-01、D-TEST-02、D-TEST-03 | §3 D12；contracts §7-12 |
| T33 | D-DEC-01 | §6.15；contracts §9 |

## 设计义务覆盖核对（design → tasks）

| Trace ID | 覆盖任务 | 状态 |
|---|---|---|
| D-DB-01 | T1、T3、T28 | ✅ |
| D-DB-02 | T2、T28 | ✅ |
| D-DAO-01 | T8、T28 | ✅ |
| D-SVC-01 | T9、T28 | ✅ |
| D-SVC-02 | T10、T28 | ✅ |
| D-SCH-01 | T7、T28 | ✅ |
| D-SCH-02 | T11、T28 | ✅ |
| D-SHK-01 | T14、T15、T29 | ✅ |
| D-SHK-02 | T15、T29 | ✅ |
| D-WIN-01 | T17、T29 | ✅ |
| D-WIN-02 | T17、T29 | ✅ |
| D-WIN-03 | T16、T29 | ✅ |
| D-WIN-04 | T16、T29 | ✅ |
| D-IPC-01 | T4 | ✅ |
| D-IPC-02 | T12、T13 | ✅ |
| D-UI-01 | T5、T6 | ✅ |
| D-UI-02 | T20 | ✅ |
| D-UI-03 | T21 | ✅ |
| D-UI-04 | T18、T19 | ✅ |
| D-UI-05 | T6、T22、T23、T30 | ✅ |
| D-RES-01 | T24、T25 | ✅ |
| D-RES-02 | T26 | ✅ |
| D-DOC-01 | T27 | ✅ |
| D-TEST-01 | T28、T32 | ✅ |
| D-TEST-02 | T29、T32 | ✅ |
| D-TEST-03 | T30、T32 | ✅ |
| D-E2E-01 | T31 | ✅ |
| D-DEC-01 | T33 | ✅ |

> 无 `action=none`/`deferred` 的设计义务被错误转成确定性实现任务；PU-1~PU-5 相关验收仅落在 T30/T33 的人工验证/记录，不改变接口硬契约。

---

## Design Drift Report（真实代码结构校准）

| 严重级别 | trace_id/任务 | 偏差类型 | design 内容 | tasks 内容 | 修复方式 |
|---|---|---|---|---|---|
| — | — | 无偏差 | 已依据 2026-12-18 实读源码核对文件路径、方法名、类型与测试位置 | 与 design/contracts 一致 | — |

**代码现实校准说明**：已逐项核对 `widgetWindow.ts`（`toggleForm/setForm/applyState/show/hide/restoreOnStartup/switching`）、`index.ts`（`applyWidgetShortcut` 内联逻辑与 `DEFAULT_WIDGET_SHORTCUT`）、`schedulerLogic.ts`（`ReminderSlot/TickPlan/inScope/planTick`）、`schedulerService.ts`（tick 与 `deleteFiredBefore`）、`schema.ts/migrate.ts/seed.ts`（单表与 MIGRATIONS 数组）、`settingRepository.ts`（`listReminderSettings/deleteFiredBefore`）、`SettingsPage.vue`/`useSettings.ts`/`desktop.ts`/`PetView.vue`/`petView.ts`、`resources.ts`/`tray.ts`/`mainWindow.ts`/`electron-builder.yml`、`tests/unit/*.spec.ts` 与 `vitest.config.ts`；无 HIGH/MEDIUM 偏差，无新增或遗漏的设计未列符号。
