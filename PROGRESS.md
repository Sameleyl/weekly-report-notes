# 进度记录

多人协作（各自都用 AI 写代码）时的交接文件：谁改了什么、为什么这么改、还剩什么。

**给 AI 助手：**

- 动手前先读最近几条记录，避免重复开发，或改坏别人刚做的功能。
- 做完一项功能或修复后，在“记录”最上面加一条，和代码一起提交；不改别人写的记录。
- 只写看代码不容易看出来的内容：目的、设计决定、对别处的影响、没验证的部分。
- 仓库是公开的，不写密钥、邮箱等个人信息。

每条记录包含：日期与标题、分支、状态、做了什么、关键设计、影响、验证、遗留。

---

## 记录

### 2026-12-23 桌宠贴边（扒着屏幕边缘探头）

- **分支**：`feature/sucheng-dev`，基于 `cc43df9`
- **状态**：功能完成，待合并到 `main`

#### 做了什么

宠物一直在桌面上有点挡视线，之前又只能整个隐藏。现在可以让它躲到屏幕边缘后面，扒着边探头看。

- 拖到左、右、底边附近松手，自动吸附贴边；也可以右键菜单“贴边 ▸ 靠左边 / 靠右边 / 靠底部”。
- 贴边后身体藏到屏幕外：左右两边歪着头探出来，一手在上一手在下扒着边；底边双手扒着，只露出眼睛以上。
- 每 16 秒一轮小动作：晃晃头，缩回去躲两秒，再探出来。系统开启“减少动画”时不播放。
- 鼠标移上去会整个钻出来，移开 0.5 秒后躲回去；打开待办清单、右键菜单或正在播放动作时不躲。
- 有新气泡时自动探出来：普通气泡最多 6 秒，提醒气泡到提醒结束。
- 拖离边缘，或右键“离开边缘”，即可取消；只点一下不会取消。
- 重启后保持贴边；分辨率或显示器变化后重新贴到同一条边。
- 不支持贴顶部，因为气泡显示在头顶上方。

#### 关键设计（改宠物窗口前请先看）

1. **贴边不会把窗口移出屏幕。** 宠物窗口（462×462）比人物大一圈，始终完整留在屏幕可用区内；贴边是在窗口内平移人物，超出窗口的部分自然被裁掉。“扒着边”的效果也靠这个裁切。这样不会露到相邻的显示器上，也不会盖住任务栏。请不要改成移动窗口出屏。
2. **位置计算集中在 `src/shared/petDock.ts`**，都是纯函数，主进程和渲染层共用。要调手感改这里的常量：
   - `PET_DOCK_SNAP_DISTANCE = 80`：离边缘多近算贴边
   - `PEEK_SIDE`、`PEEK_BOTTOM`：探头姿势（歪头角度、露出多少、手的位置），长度都是头部半径的倍数
   - `PEEK_DUCK`：往回躲的距离
3. **新宠物包要支持探头，在 `manifest.json` 里加可选的 `peek`**：`head` 是待机动画里头部的圆心和半径，`hand` 是一张手指朝上的手部图片。不加也能贴边，只是退回到“直接藏掉一部分身体”，没有歪头和手。人物范围仍取自 `hitRegion`，也要填准。
4. **分工**：主进程只记录“贴在哪条边”（`dock`），是否收起由渲染层 `PetApp.vue` 的 `tucked` 决定，不持久化。
5. **探头时固定播放待机动画**，不跟随业务状态：其他动画的头部位置不同，还带道具，和探头姿势对不上。
6. **姿势写在外层 `.pet-rig` 上**，用 CSS 的 `translate`/`rotate` 做过渡，`transform` 留给小动作。换动画时 `<video>` 会重建，姿势写在它上面会丢失过渡。
7. **收起时气泡不渲染。** 新增气泡类型时，只要气泡 `id` 变化，宠物就会探出来，不用另外处理。

#### 接口变化

- `PetDockEdge = 'left' | 'right' | 'bottom'`（新类型）
- `PetInstanceState.dock?`：随 `pet_subsystem_state` 持久化，旧数据没有该字段时按未贴边处理，不需要迁移
- `PetInstanceViewDTO.dock`
- `pet:intent` 新增 `menu-dock-left`、`menu-dock-right`、`menu-dock-bottom`、`menu-undock`
- `PetPackManifest.peek?`（宠物包可选字段，由 `petPack.ts` 校验）
- `pet:drag` 返回值从 `{ x, y }` 变为 `{ x, y, offsetX, offsetY }`

#### 改动文件

| 文件 | 改动 |
|------|------|
| `src/shared/petDock.ts`（新） | 贴边位置和探头姿势计算 |
| `src/shared/types.ts`、`src/main/ipc/validate.ts` | 上述接口与校验 |
| `src/shared/petPack.ts` | 校验 `peek` |
| `src/renderer/pet-packs/default-fish/manifest.json`、`assets/peek-hand.svg`（新） | “大肥鱼”的头部范围和扒边的手 |
| `src/main/pet/PetWindowManager.ts` | `dock()`；松手时判断贴边还是甩抛；启动和显示器变化时重新贴边 |
| `src/main/pet/PetWindowController.ts` | 拖拽时返回人物平移量 |
| `src/main/pet/PetStateStore.ts`、`src/main/pet/physics.ts` | 保存 `dock`；`workAreaOf()` 取所在屏幕 |
| `src/main/pet/director/PetDirector.ts`、`src/main/index.ts` | 处理新菜单项；传入 `getManifest` |
| `src/renderer/pet/PetStage.vue` | 探头姿势、手和小动作，点击范围跟随、指针捕获（在任务栏上松手也能收到） |
| `src/renderer/pet/PetApp.vue` | 收起与探出的时机，气泡和清单的位置 |
| `src/renderer/pet/PetContextMenu.vue` | “贴边”“离开边缘”菜单 |
| `src/renderer/pet/PetBubble.vue`、`PetChecklist.vue` | 气泡尖角跟随人物 |
| `tests/unit/petDock.spec.ts`（新）、`petDirector.spec.ts`、`petValidate.spec.ts`、`petPackManifest.spec.ts` | 测试 |
| `resources/ASSETS-LICENSE.md` | 登记新画的手 |

#### 与 `d93ef74`（日报、气泡自动消失）的关系

两边都改了 `src/main/index.ts`、`src/main/ipc/validate.ts`、`PetDirector.ts`、`src/shared/types.ts`。已在临时目录试合并：没有冲突，类型检查通过，152 个测试全部通过；合并后的版本还没有实际运行过。合并后的行为：

- 新增、完成类气泡 3 秒后自动消失，贴边的宠物随之收回，早于这里的 6 秒。
- 逾期气泡显示 8 秒，但贴边时宠物 6 秒就收回，最后 2 秒看不到。想看满 8 秒，把 `PetApp.vue` 的 `DOCK_NOTICE_MS` 改成不小于 8000。
- “仅重要变化”模式下，新增、完成待办不再出气泡，贴边的宠物也就不会探出来。

#### 验证

- 本分支：类型检查、构建通过，149 个测试全部通过。
- 实际运行（模拟鼠标操作）：三条边的吸附、探头、钻出和躲回，新增待办时探出，清单勾选，播放动作时不躲、播完再躲，右键菜单贴边和取消，拖离，重启后保持。
- **没验证**：贴边时真实触发一次定时提醒；真实双显示器（只有单元测试）；打包后的安装版。

#### 参考

网上同类做法，只参考了思路，没有使用其代码或素材：[KuroCat #103](https://github.com/chanke17/KuroCat/pull/103)（双爪扒边，只露眼睛）、[dsh-pet-indesktop](https://github.com/Littlecool9/dsh-pet-indesktop)（同一形象，歪头探出）、[tauri_pet](https://github.com/BlazeSnowFork/tauri_pet)（歪头加单手撑边）。

#### 遗留

- 手是新画的一张静态图，不会单独活动；想要更自然，可以专门做一段“扒边偷看”的动画。
- 目前没有“贴边”开关，拖到边缘附近松手就会吸附；如果觉得容易误触，可以调小 `PET_DOCK_SNAP_DISTANCE`。
- 本机没有 GitNexus，改动前的影响分析用搜索引用加测试代替。
