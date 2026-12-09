# 编码假设 — weekly-todo-reminder

> 以下为实现阶段形成的可验证假设；如与后续口径冲突，按变更流程调整。

| # | 依据 | 假设值 | 影响文件 | 验证方式 | 调整点 |
|---|---|---|---|---|---|
| A-1 | design 未明确“提醒总开关”是否影响自动汇总 | 总开关关闭时，11:30/16:30 提醒与周五 16:30 自动汇总都不触发 | `src/main/services/schedulerService.ts`、设置页文案 | 关闭开关后观察调度日志/汇总不生成 | 若产品要求“仅停提醒、保留自动汇总”，改 `planTick` 的 summary 分支条件 |
| A-2 | “至多一次”幂等键需覆盖汇总动作 | 周五汇总使用 `fired:<YYYY-MM-DD>:summary` 独立幂等键 | `src/main/services/schedulerLogic.ts` | schedulerTick 单测 + 运行日志 | 如需与提醒共用键，调整 `summaryKey` |
| A-3 | electron-vite 开发态 `app.isPackaged` 不可靠 | 以 `process.env.ELECTRON_RENDERER_URL` 是否存在判定开发态 | `src/main/utils/resources.ts`、`src/main/system/loginItem.ts` | `npm run dev` 成功导入内置节假日；开发态不写注册表 | 若替换构建工具，改为显式 `app.isPackaged` 或构建常量 |
| A-4 | better-sqlite3 v13 为 N-API 预编译 | 关闭 electron-rebuild，打包直接携带预编译 `.node` | `electron-builder.yml` | Electron 45.6.2 主进程 `require` 冒烟通过 | 若升级到非 N-API 版本，恢复 rebuild 流程并配置镜像 |
| A-5 | 节假日数据版本 | 首版版本号 `20261209`；数据更新时手工提升 `HOLIDAY_DATASET_VERSION` 并重跑脚本 | `scripts/fetch-holidays.mjs`、`resources/holidays/holidays.json` | 启动导入日志 `version=20261209` | 年度更新时提升版本号 |
| A-6 | 品牌命名 | 界面品牌使用产品名“周报便签”；“青墨工作笺”作为视觉方向名不直接展示 | `src/renderer/components/AppLayout.vue` | UI 截图 | 如需统一为“青墨工作笺”，改品牌名与安装器 productName（需评估已安装用户升级） |
| A-7 | 原型 capability 裁剪 | 不实现提醒时间编辑、复制本周待办、侧栏打开小窗、演示状态选择器 | 渲染层各页面 | 对照原型差异清单 | 如需新增能力，先走接口契约变更（新增 IPC 通道） |
| A-8 | 删除确认方式 | 渲染层使用 `window.confirm`；托盘退出使用主进程 `dialog` | `TodayPage.vue`、`TodosPage.vue`、`SettingsPage.vue`、`src/main/index.ts` | 人工点击验证 | 如需自定义对话框，替换为组件级 dialog |
| A-9 | 提示图标 | 使用内联 SVG symbol（Lucide 风格），无外部图标/字体依赖 | `IconSprite.vue`、`AppIcon.vue` | 构建产物离线可用 | 如引入图标库需评估体积 |
