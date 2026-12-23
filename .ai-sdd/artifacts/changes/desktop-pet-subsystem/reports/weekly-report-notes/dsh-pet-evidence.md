# dsh-pet 证据核对（Phase 0.1）

> 状态：已完成（基于用户手动下载的本地快照 `d:\utils\周报便签\dsh-pet-main\`）
> 记录时间：2026-12-23

## 来源

- 本地目录：`d:\utils\周报便签\dsh-pet-main\`（无 `.git`，无法记录 commit；包版本 `dsh-pet/package.json` = `dsh-pet@0.4.14`）
- 仓库：`PC2005-cloud/dsh-pet`（GitHub）

## 已核对文件与结论

| 核对项 | 证据文件 | 实际值/结论 |
|---|---|---|
| 默认宠物尺寸 | `dsh-pet/assets/config.jsonc` `pets[0]`、`dsh-pet/src/shared/pet-size.ts`、`src/shared/physics/throw.ts` | 默认宽度 `size = 462` px；画布 16:9，高度 = `size × 9/16 ≈ 260`；默认位置 `corner: top-right, marginX: 24, marginY: 100` |
| 画布与命中区 | `src/shared/constants.ts` | 画布 `640×360`；命中矩形 `HIT_BOX = { x0: 200, y0: 50, x1: 440, y1: 335 }`（像素矩形，非 alpha 遮罩）；`DRAG_THRESHOLD = 5`；`MIN_REACHABLE_PX = 24`；`PET_REF_WIDTH = 462` |
| 物理默认参数 | `src/shared/physics/constants.ts`、`assets/config.jsonc` `physics` | `gravity = 1400 px/s²`、`restitution = 0.78`、`groundFriction = 2.5 /s`、`ceilingBounce = true`、`throwPower = 1`、`MAX_THROW_SPEED = 3600 px/s`、`MAX_STEP_DT = 0.05`、`REST_NORMAL = 40`、`REST_TANGENT = 15`、`DEAD_ZONE_SPEED = 500` |
| 素材格式 | `src/shared/constants.ts`、`assets/webm/` | `.webm`（VP9-alpha，透明）；共 115 段动画；只读复制所需 5 段（约 2.1MB，T-9） |
| 状态/动画清单 | `assets/config.jsonc` `animations` | `idle: ["待机呼吸休闲"]`；`clicks: 点击回应-*`；`events.workStatus: [思考冒泡, 忙碌点按, 清点归档, 原地踱步张望, 雀跃庆祝, 垂头叹气冒汗]`（index 4 = success）；`sleep: [{ start: 睡觉-开始, loop: 睡觉-循环, end: 睡觉-起来 }]`；`impacts: ["碰撞回应-眩晕扶额"]` |
| 许可/署名 | `LICENSE`（根与 `dsh-pet/` 均为 MIT）、`README.md` §许可 | 代码 MIT（Copyright 2026 PC2005-cloud）；素材允许开源使用，角色形象「大肥鱼」为 CC BY-NC-SA 4.0（署名·非商业·相同方式共享） |

## 已回填项

### 1. `src/main/pet/physics.ts`（`PET_PHYSICS_DEFAULTS`）

已回填：`gravity=1400`、`restitution=0.78`、`groundFriction=2.5`、`ceilingBounce=true`、`maxSpeed=3600`、`restNormal=40`、`restTangent=15`、`maxDt=0.05`。
`step()` 改为重力积分 + 法向反弹 + 地面切向摩擦；非有限输入直接返回安全位置并归零速度。
保留与 design/contracts 一致的差异：位置始终夹取在 workArea 内（dsh-pet 允许窗口外挂、仅留 24px 命中区可见，本实现按 contracts §3.1 不越出可用区）。

### 2. `src/renderer/pet-packs/default-fish/`

- `manifest.json`：`size: 462`、新增可选 `aspectRatio: 0.5625`（16:9 画布在方形窗口内垂直居中渲染）；`hitRegion` 由 `HIT_BOX` 换算（画布水平居中、垂直居中，窗口 462×462）：`{ x: 144, y: 137, width: 173, height: 206 }`；`attribution` 更新为 MIT + CC BY-NC-SA 4.0。
- 五语义 → 现有动画映射（适配层决策，不新增素材）：
  - `idle` → `待机呼吸休闲` → `assets/idle.webm`（loop）
  - `focus` → `工作状态-忙碌点按` → `assets/focus.webm`（loop）
  - `celebrate` → `工作状态-雀跃庆祝` → `assets/celebrate.webm`（loop=false, next=`idle`）
  - `alert` → `打瞌睡被惊醒` → `assets/alert.webm`（loop=false, next=`idle`）
  - `sleep` → `睡觉-循环` → `assets/sleep.webm`（loop）
- 素材复制自 `dsh-pet-main/dsh-pet/assets/webm/`，重命名为 ASCII 文件名（`idle/focus/celebrate/alert/sleep.webm`），删除原占位 `placeholder.svg`。

### 3. 其他回填

- `src/shared/pet.ts`：`PET_DEFAULT_SIZE` 由占位 96 改为 462。
- `src/renderer/pet/PetStage.vue`：支持 `.webm` `<video>` 透明播放、16:9 画布垂直居中、`manifest.next` 动画衔接、命中区按 `size / manifest.size` 缩放。
- `src/renderer/pages/AboutPage.vue`：许可文案改为“代码 MIT；素材与「大肥鱼」形象 CC BY-NC-SA 4.0”。

## 保留差异 / 待人工确认

- `DRAG_THRESHOLD`：dsh-pet 为 5px，contracts §6.1 约定 4px，保留 4px。
- 默认尺寸 462 为 dsh-pet 画布宽度；`contracts.md` 中 `size` 语义为“方形窗口边长”，因此窗口保持 462×462，16:9 视频在窗口内垂直居中（`aspectRatio` 为适配层可选字段）。若需窗口本身 16:9，需要调整 contracts §3.1/§3.3 的数据契约。
- 关于页文案与内置 5 段素材清单需用户按任务 10.1 最终确认（素材 CC BY-NC-SA 4.0，不可商用）。
