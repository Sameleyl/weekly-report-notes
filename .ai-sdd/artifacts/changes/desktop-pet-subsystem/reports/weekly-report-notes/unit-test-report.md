# 单元测试报告 — desktop-pet-subsystem

- 执行时间：2026-12-23（Phase 0.1 dsh-pet 证据回填后复跑）
- 仓库：`weekly-report-notes`

## 命令与结果

| 命令 | 退出码 | 结果 |
|---|---|---|
| `npm run typecheck` | 0 | 通过（vue-tsc + tsc） |
| `npm test` | 0 | 16 个测试文件、128 个用例全部通过 |
| `npm run build` | 0 | 生成 `out/main/index.js`、`out/preload/index.js`、`out/renderer/{index,pet,widget}.html` 与 `out/renderer/pet-packs/default-fish/**`（manifest + 5 段 webm，约 2.1MB）；无 `reminder.html` |

## 物理参数回填验证（Phase 0.1）

- `PET_PHYSICS_DEFAULTS` 与 dsh-pet 一致：`gravity=1400`、`restitution=0.78`、`groundFriction=2.5`、`ceilingBounce=true`、`maxSpeed=3600`、`restNormal=40`、`restTangent=15`、`maxDt=0.05`。
- `petPhysics.spec.ts` 新增/更新覆写：默认参数断言、重力落底静止、边缘反弹与恢复系数、贴地切向摩擦归零、跨屏、NaN/Infinity 安全值。

## 跳过 / 阻塞项

- T-3（阶段 3 休眠触发条件与冷却/时长调参）按任务约定 deferred，仅保留骨架常量。
- 真实桌面交互（点击穿透、多屏 DPI、甩抛手感、提醒触发、托盘/快捷键）需按 `test-cases/weekly-report-notes/manual-validation.md` 在 Windows 桌面人工验证。
