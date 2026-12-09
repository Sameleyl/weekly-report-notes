# 单元测试报告 — weekly-report-notes

- 变更：`weekly-todo-reminder`
- 执行时间：2026-12-09
- 命令：`npm run test`（Vitest 5.1.2）
- 退出码：0
- 结果：**6 个测试文件 / 29 条用例全部通过**
- 长期回归位置：`tests/unit/`（仓库内）
- 本轮报告位置：`.ai-sdd/artifacts/changes/weekly-todo-reminder/reports/weekly-report-notes/`

## 用例分布

| 文件 | 覆盖内容 | 用例数 | 结果 |
|---|---|---:|---|
| `tests/unit/dateWeek.spec.ts` | 周一/周日边界、跨月跨年、闰年、非法日期、本地格式化 | 5 | 通过 |
| `tests/unit/holidayService.spec.ts` | 周末/节假日/工作日判定、导入幂等、非法 JSON 不写入 | 3 | 通过 |
| `tests/unit/schedulerTick.spec.ts` | 命中/重复 tick 幂等、周末节假日跳过、恢复不补发、周五双动作 | 6 | 通过 |
| `tests/unit/summarySnapshot.spec.ts` | 分组排序、周末/跨周排除、空周 | 3 | 通过 |
| `tests/unit/todoService.spec.ts` | 创建/编辑/勾选/删除、空内容、不存在、事务回滚 | 7 | 通过 |
| `tests/unit/summaryService.spec.ts` | 周一校验、生成计数、空周、重复生成保留备注、备注校验/不存在 | 5 | 通过 |

## 其它验证

| 验证 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm run typecheck`（vue-tsc + tsc） | 通过（退出码 0） |
| 生产构建 | `npm run build` | 通过（main/preload/renderer 三端产物生成） |
| Windows 打包 | `npm run build:win` | 通过，产出 `dist/周报便签-Setup-0.1.0.exe`（约 125.6 MB） |
| DDL 空库执行 | 本地临时库执行 `sql/schema-v1.sql` | 6 表 + 5 索引创建成功；`week_start` 唯一约束与外键级联生效；T10.2 已执行到工具库并与运行期库结构比对一致（11 对象、无 SQL 差异） |
| 开发态启动 | `npm run dev` | 主进程无未捕获异常；userData 自动建表、种子 3 行、导入 62 条节假日 |
| UI 原型返工预览 | 临时截图脚本（已清理） | 6 页面截图落盘 `reports/weekly-report-notes/ui/`，无渲染 console 错误 |

## Post-apply Follow-up 验证（2026-12-09）

| 验证 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npm run typecheck` | 通过 |
| 单元测试 | `npm run test` | 6 文件 / 29 用例全绿 |
| 生产构建 | `npm run build` | 通过 |
| Windows 打包 | `npm run build:win` | 通过，重新产出 `dist/周报便签-Setup-0.1.0.exe` |
| UI 预览 | 临时 Electron 截图（无边框窗口 + mock IPC） | `reports/weekly-report-notes/ui-followup/`：自定义标题栏、全部待办时间筛选、周汇总按日筛选、设置页；无 console 错误 |
