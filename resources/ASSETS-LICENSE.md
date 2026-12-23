# 资源来源与许可说明（ASSETS-LICENSE）

日期：2026-12-18

## 涉及资源

| 资源 | 说明 | 来源 | 许可 |
| --- | --- | --- | --- |
| `resources/icon.svg` | 品牌主图标矢量源（512×512，白色圆角底 + 黑色手写体 `todo` 路径 + 右下灰色圆点） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `resources/icon-small.svg` | 小尺寸简化图标矢量源（加粗笔画、更大字幅、缩小圆点） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `resources/icon.ico` | 由上述 SVG 经 `scripts/build-icon.mjs` 本地离屏渲染生成的多尺寸 ICO（16/24/32/48/64/128/256） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `src/renderer/components/PetMascot.vue` 内联 SVG | 桌面宠物“便签小精灵”视觉形象（纯组件内联矢量，无外部图片） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `src/renderer/pet-packs/default-fish/assets/peek-hand.svg` | 宠物贴边时扒着屏幕边缘的小手（参照“大肥鱼”形象的画风和配色绘制） | 为本项目绘制，配合 dsh-pet 形象使用 | 与宠物包素材一致：CC BY-NC-SA 4.0，仅限非商业使用 |

## 合规声明

1. 上述全部视觉素材均为本项目**自绘原创**矢量路径，未使用任何系统字体、在线字体、外部图片或远程链接。
2. 明确**未使用**奶龙、DeepSeek 二创等任何第三方角色、形象或受版权/商标保护的素材。
3. 全部资源随应用**本地打包**，运行期**不发起任何网络请求**；渲染层 CSP 保持 `default-src 'self'; img-src 'self' data:` 不放宽。
4. `scripts/build-icon.mjs` 仅作为构建期工具在本机使用既有 Electron 离屏渲染，不访问网络、不引入额外 npm 依赖。
