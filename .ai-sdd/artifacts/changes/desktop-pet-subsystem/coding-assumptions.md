# coding-assumptions — desktop-pet-subsystem

> 说明：Phase 0.1 已按用户提供的本地 `dsh-pet-main` 快照核对回填；以下记录适配层决策与保留差异。

| # | 依据 | 取值/说明 | 影响文件 | 验证方式 | 调整点 |
|---|---|---|---|---|---|
| A1 | dsh-pet `assets/config.jsonc` `pets[0].size`、`throw.ts` 9/16 比例（T-4/T-8 已核对） | 默认宽度 462 DIP；画布高宽比 0.5625；窗口保持 462×462（contracts `size` 方形边长语义），16:9 视频垂直居中渲染；默认位置主屏右上内缩 24px | `src/shared/pet.ts`、`src/main/pet/PetStateStore.ts`、`default-fish/manifest.json`、`src/renderer/pet/PetStage.vue` | 单测（Size/可见区）；构建产物含 5 段 webm；人工桌面验证 | 若需窗口本身 16:9，需调整 contracts §3.1/§3.3 的 `size` 数据契约 |
| A2 | dsh-pet `src/shared/physics/constants.ts` + `config.jsonc` `physics`（T-4 已核对） | `gravity=1400`、`restitution=0.78`、`groundFriction=2.5`、`ceilingBounce=true`、`maxSpeed=3600`、`restNormal=40`、`restTangent=15`、`maxDt=0.05` | `src/main/pet/physics.ts` (`PET_PHYSICS_DEFAULTS`) | `petPhysics.spec` 覆盖默认参数、反弹、重力落底、跨屏、静止、NaN | 阶段 3 如需调参统一改该常量对象 |
| A3 | dsh-pet `assets/config.jsonc` `animations`、`assets/webm/`（T-4/T-11 已核对） | 五语义映射现有动画：idle=待机呼吸休闲、focus=工作状态-忙碌点按、celebrate=工作状态-雀跃庆祝（next idle）、alert=打瞌睡被惊醒（next idle）、sleep=睡觉-循环；复制 5 段 webm（约 2.1MB）并重命名为 ASCII | `src/renderer/pet-packs/default-fish/**`、`PetStage.vue` | 构建复制到 `out/renderer/pet-packs/`；`petPackManifest.spec` 校验 manifest 结构；人工验证播放 | 如需 richer 动画池，可扩充 manifest `animations` 数组（字段已支持 loop/next） |
| A4 | dsh-pet `src/shared/constants.ts` `HIT_BOX`（T-7 已核对，矩形命中区）；tasks 8.4 | 命中区为矩形而非 alpha 遮罩；按 `HIT_BOX {200,50,440,335}` / 640×360 换算到 462 窗口为 `{x:144,y:137,width:173,height:206}`；渲染层按 `size / manifest.size` 缩放判定；alphaMask 仍按遮罩图比例采样 | `default-fish/manifest.json`、`PetStage.vue` | 单测校验 manifest；人工验证穿透/命中 | 若改为 alpha 遮罩，在 manifest 切 `hitRegion.alphaMask` 即可 |
| A5 | contracts §4.2、tasks 5.2 | 五项气泡文案为固定中文短句（见 `PetBubblePolicy`） | `src/main/pet/director/PetBubblePolicy.ts` | `petBubblePolicy.spec` 断言类型/优先级/禁用旧语义 | 如需文案微调直接改常量字符串 |
| A6 | contracts §4.4（T-3 阶段 3 待确认） | 冷却骨架：reminder 8000ms、feedback 3000ms、todoCount 60000ms、overdue 300000ms、celebrate 6000ms | `src/main/pet/director/PetStateMachine.ts` | `petStateMachine.spec`/`petDirector.spec` 使用假时钟覆盖 | 阶段 3 调参统一改 `PET_COOLDOWN_MS` |
| A7 | design §5.2、D-HOST-01 | 新增实例 id 取最小未占用 `pet-<n>`；位置在首只基础上每级偏移 24px 并夹取可见区 | `src/main/pet/PetWindowManager.ts` | `typecheck` 通过；人工验证多开 | 如需持久化自定义 id 可从状态读取 |
| A8 | D-LEG-03 | 仅当旧键存在且解析出有效位置/可见性时 `migratedFromWidgetState=true` 并删除 `widget_pet_state` | `src/main/pet/PetStateStore.ts` | `petStateStore.spec` 覆盖迁移与幂等 | 若需无旧键也标记迁移，可调整 `migrateFromLegacy` |
| A9 | dsh-pet `DRAG_THRESHOLD=5` vs contracts §6.1 约定 4px | 保留 4px（契约优先） | `src/shared/pet.ts` | 单测/人工验证 | 如需与 dsh-pet 一致改 `PET_DRAG_THRESHOLD` |
| A10 | dsh-pet 允许窗口外挂仅留 24px 命中区可见 vs contracts §3.1 | 保持位置完整落在 workArea 内（契约优先） | `src/main/pet/physics.ts` | `petPhysics.spec` 边界夹取断言 | 如需外挂需修订 contracts §3.1 |
