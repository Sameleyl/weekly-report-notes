# human-config-checklist — desktop-pet-subsystem

> 本次不涉及页面网关、BSV/CSF、ET 等配置项，也不生成 SQL/配置模板。以下为需人工确认/真实环境验证项。

| # | 动作 | 说明 | 关联任务 |
|---|---|---|---|
| 1 | 确认关于页署名与素材许可文案 | 已依据本地 `dsh-pet-main` 的 `LICENSE`（MIT）与 `README.md` §许可（代码 MIT；素材允许开源使用，角色形象「大肥鱼」为 CC BY-NC-SA 4.0 署名·非商业·相同方式共享）更新 `AboutPage.vue`；核对打包内置素材清单（5 段 webm，约 2.1MB，均来自 dsh-pet）。请用户最终确认文案与署名主体 | 10.1、8.10 |
| 2 | 确认默认尺寸/窗口形态 | dsh-pet 默认宽度 462、画布 16:9；当前实现窗口为 462×462 方形（视频垂直居中，命中区按 HIT_BOX 换算）。如需窗口本身 16:9，需要调整 contracts §3.1/§3.3 的 `size` 数据契约后另行变更 | 0.1、3.1、8.3、8.4 |
| 3 | 真实桌面人工验证 | 按 `test-cases/weekly-report-notes/manual-validation.md` 验证点击穿透、拖拽/甩抛（含重力落地/反弹）、多屏/DPI、托盘/快捷键、提醒气泡、清单勾选、卡片回归、关于页离线 | 4.x、8.x、9.3 |
| 4 | 确认前端呈现细节 | 宠物窗口 462×462，清单/菜单/气泡均渲染在该窗口内；真实素材下确认浮层展示是否满足需要 | 8.4-8.7 |

> Phase 0.1 外部证据核对（原阻塞项）已通过用户手动下载的 `dsh-pet-main` 完成，见 `reports/weekly-report-notes/dsh-pet-evidence.md`。
