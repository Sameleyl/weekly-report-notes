# 资源来源与许可说明（ASSETS-LICENSE）

日期：2026-12-29

## 涉及资源

| 资源 | 说明 | 来源 | 许可 |
| --- | --- | --- | --- |
| `resources/icon.svg` | 品牌主图标矢量源（512×512，用户选定的「周历索引」原型 C：浅蓝圆角底、深蓝日历线条及周进度选中条） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `resources/icon-small.svg` | 小尺寸简化稿（加粗日历轮廓与周进度条，简化日期格，适配 16/24/32 px） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `resources/icon.ico` | 由上述 SVG 本地渲染封装的多尺寸 ICO（16/24/32/48/64/128/256，32 位透明 PNG 帧）；可用 `npm run build:icon` 从两份源图重新生成 | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `src/renderer/components/PetMascot.vue` 内联 SVG | 桌面宠物“便签小精灵”视觉形象（纯组件内联矢量，无外部图片） | 自绘原创 | 随项目 `UNLICENSED` 自有资产，可随应用分发 |
| `src/renderer/pet-packs/default-fish/assets/peek-hand.svg` | 宠物贴边时扒着屏幕边缘的小手（参照“大肥鱼”形象的画风和配色绘制） | 为本项目绘制，配合 dsh-pet 形象使用 | 与宠物包素材一致：CC BY-NC-SA 4.0，仅限非商业使用 |

## 合规声明

1. 表内所列自绘矢量素材均为本项目**自绘原创**矢量路径，未使用任何系统字体、在线字体、外部图片或远程链接。
2. 上述自绘图标及旧版便签小精灵未使用第三方角色；当前默认桌面宠物包含下述第三方角色和素材。
3. 全部资源随应用**本地打包**，运行期**不发起任何网络请求**；渲染层 CSP 保持 `default-src 'self'; img-src 'self' data:` 不放宽。
4. `scripts/build-icon.mjs` 仅作为构建期工具在本机使用既有 Electron 离屏渲染，不访问网络、不引入额外 npm 依赖。

## 默认桌面宠物第三方署名

- 上游：[PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)，代码 MIT；版权及许可全文见同目录 `dsh-pet-MIT.txt`。
- 动画及角色：社区二创「大肥鱼」鲸鱼娘，原型「溟月」出自 [上善无形](https://space.bilibili.com/4456176)，女仆鲸鱼娘设计出自 [ZipZipPipe](https://space.bilibili.com/4168597)，非 DeepSeek 官方形象。
- 默认鱼宠物包及适配素材（含本项目新增的贴边小手）在 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 下提供，遵守署名、非商业及相同方式共享条款。原声明：[形象授权](https://www.bilibili.com/opus/1247156596114456581)。
