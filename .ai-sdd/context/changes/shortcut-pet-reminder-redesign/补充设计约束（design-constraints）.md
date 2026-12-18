<!--
【文档说明】
承载内容：shortcut-pet-reminder-redesign 变更的补充设计约束
内容来源：.ai-sdd/requirements/shortcut-pet-reminder-redesign/discover-2026-12-17.md（无实时问答，采用合理默认值）
对 Agent 的意义：约束 design/tasks 的技术选择，避免与既有实现冲突
加载建议：proposal / design 阶段命中本 change 时加载
-->

# 补充设计约束 — shortcut-pet-reminder-redesign

| # | 约束项 | 决策 | 理由 |
| --- | --- | --- | --- |
| 1 | pet 形态置顶 | pet 形态 `alwaysOnTop` 恒为 true，级别 `screen-saver`（与卡片 pinned 级别一致）；不抢占焦点（showInactive/焦点策略）、沿用 `skipTaskbar` | R3 明确要求"实时放在所有窗口的最前面"；沿用既有 `pinned` 的 `screen-saver` 实践 |
| 2 | 快捷键展开置顶 | 快捷键按下：隐藏或 pet 态 → 展开/切换为 card 并置顶、聚焦到最前；card 态再按 → 收起回 pet（保留双形态切换） | R2 要求"按下后直接弹到最前面展开，平时就是 todo 桌面宠物形态" |
| 3 | 提醒配置数据模型 | 复用 `reminder_setting` 表（id/kind/fire_time/weekday_scope/enabled）；`weekday_scope` 扩展为逗号分隔数字集合（1=Mon…7=Sun）或 JSON 数组，兼容旧值 `MON_FRI`→1-5、`FRI`→5；时间段起止字段（如 `start_time`/`end_time`）由 design 定名；旧种子继续可用 | 表已支持多行配置；最小化改动并保证迁移兼容 |
| 4 | exe 图标交付 | 产出多尺寸 `resources/icon.ico`（16/24/32/48/64/128/256），以 `todo` 手写体为主元素（白底黑字 + 灰点方向）；核对托盘/窗口图标（`src/main/utils/resources.ts`、`setIcon`）是否同步更新 | R5 要求设计 exe logo；`electron-builder.yml` 已引用 `resources/icon.ico` |
| 5 | 节假日/周末与自定义星期 | 用户显式勾选的星期几优先（选周六即周六生效）；法定节假日默认仍不提醒（沿用 `isNonWorkday` 排除） | 兼顾灵活性与既有"工作日"口径 |
| 6 | 零网络硬约束 | 宠物素材、logo 资源全部本地打包，不引入运行期网络请求 | 沿用既有验收口径"运行期零网络" |
| 7 | 不破坏既有制品 | 本变更为增量：不重写 `weekly-todo-reminder`、`desktop-widget`、`desktop-widget-pet` 既有制品；不归档已有变更 | 调度备注与既有工作流约束 |
| 8 | 定时调度幂等 | 提醒触发沿用既有"仅当前分钟命中且幂等键未消费时触发、不做补发"的 `planTick` 判定模式 | 避免重复提醒与补发风暴 |

## 待设计阶段细化（不阻塞 proposal/specs）

| # | 待细化项 | 说明 |
| --- | --- | --- |
| D1 | `weekday_scope` 新存储格式 | 逗号分隔数字集合（如 `1,3,5`）或 JSON 数组（`[1,3,5]`），需迁移旧值并更新 `inScope` 判定 |
| D2 | 时间段字段放置 | 新增 `start_time`/`end_time` 列还是复用 `fire_time` 并扩展表结构，由 design 决策（需给出迁移 SQL） |
| D3 | 宠物置顶与全屏应用/焦点策略 | `screen-saver` 级别是否满足"所有窗口最前"；是否 `showInactive` 避免抢焦点 |
| D4 | 宠物素材形态与格式 | 静态图/序列帧/SVG/WebP 等，需评估性能与打包体积 |
| D5 | logo 源文件交付 | 是否同时交付 SVG/AI 源文件并在仓库留档 |
