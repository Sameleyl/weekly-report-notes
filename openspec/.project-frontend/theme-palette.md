# 主题配色基线 · 周报便签

> source: mined（存量工程 CSS 令牌挖掘）
> 挖掘日期：2026-12-18
> 主要证据：`src/renderer/styles/base.css` 的 `:root` 变量定义与既有组件类。
> 适用路径：所有前端编码与 `fe-self-check` 颜色配色维度自检。

## 1. 设计基调

- 风格关键词：iOS 经典极简、分组灰底 + 白色内嵌卡片、发丝分隔线、蓝色主行动。
- 主题：浅色单主题（`color-scheme: light`），不提供亮/暗切换。
- 本次变更（`shortcut-pet-reminder-redesign`）不引入新视觉风格、不新增色值；新组件全部复用既有令牌。

## 2. 色彩令牌表

| 令牌 | 色值 | 用途 | 来源证据 |
| --- | --- | --- | --- |
| `--bg` | `#f2f2f7` | 页面/分组灰底 | `src/renderer/styles/base.css` `:root` |
| `--card` | `#ffffff` | 卡片、输入、弹层、反白文字 | 同上 |
| `--label` | `#1c1c1e` | 主文字、手写体描边 | 同上 |
| `--secondary` | `#6e6e73` | 次要文字、说明 | 同上 |
| `--tertiary` | `#8e8e93` | 三级文字、占位符、宠物空闲状态点 | 同上 |
| `--separator` | `rgba(60, 60, 67, 0.18)` | 发丝分隔线/边框 | 同上 |
| `--separator-strong` | `rgba(60, 60, 67, 0.3)` | 强边框/关闭轨道 | 同上 |
| `--fill` | `rgba(120, 120, 128, 0.12)` | 次级按钮/悬浮填充 | 同上 |
| `--fill-strong` | `rgba(120, 120, 128, 0.2)` | 次级按钮 hover/宠物阴影 | 同上 |
| `--blue` | `#0a6cff` | 品牌主色、主按钮、链接、激活态、宠物活跃状态点 | 同上 |
| `--blue-strong` | `#0057d6` | 主按钮 hover | 同上 |
| `--blue-soft` | `color-mix(in srgb, var(--blue) 12%, #ffffff)` | 蓝色浅底标签/激活背景 | 同上 |
| `--green` | `#34c759` | 成功/启用状态、开关开启 | 同上 |
| `--red` | `#d70015` | 危险/错误 | 同上 |
| `--red-soft` | `color-mix(in srgb, var(--red) 10%, #ffffff)` | 错误浅底 | 同上 |
| `--orange` | `#c93400` | 警示/待处理 | 同上 |
| `--radius-card` | `12px` | 卡片圆角 | 同上 |
| `--radius-ctl` | `10px` | 控件圆角 | 同上 |
| `--shadow-float` | `0 18px 50px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.06)` | 浮层阴影 | 同上 |
| `--font` | `system-ui, -apple-system, 'SF Pro Text', 'Segoe UI', 'PingFang SC', 'Microsoft YaHei UI', 'Microsoft YaHei', sans-serif` | 全局字族 | 同上 |

## 3. 字体与字号

- 字族：`var(--font)`；等宽路径/代码使用既有 `'Consolas', monospace` 类 `.path-value`。
- 层级：页面大标题约 28px/700；分组标题 15px/600；正文 14–15px；辅助说明 12–12.5px；标签 12px。

## 4. 圆角 / 阴影 / 间距基础

- 卡片 `12px`（`--radius-card`），控件 `10px`（`--radius-ctl`），胶囊 `999px`。
- 浮层使用 `--shadow-float`；设置分组内边距与行间距沿用 `.settings-group` / `.setting-row`。
- 过渡时长 120–200ms（既有按钮/开关/动画节奏）。

## 5. 组件映射（本项目 Vue 原生类）

| 语义 | 既有类 | 用色 |
| --- | --- | --- |
| 主操作按钮 | `.btn.btn-primary` | `--blue` / 反白 `--card`；hover `--blue-strong` |
| 次操作按钮 | `.btn` / `.btn-quiet` | `--fill` / `--blue` |
| 危险按钮/图标 | `.btn-danger` / `.icon-btn.danger` | `--red` / `--red-soft` |
| 启用开关 | `.switch` + `.switch-track` | 开启 `--green`，关闭 `--separator-strong` |
| 状态标签 | `.tag` / `.tag-teal` / `.tag-clay` | 中性 `--fill` / 主色 `--blue-soft` / 危险 `--red-soft` |
| 表单错误 | `.field-error` | `--red` |
| 表单辅助 | `.field-help` | `--secondary` |
| 宠物活跃/空闲 | `PetMascot.vue` | 状态点 `--blue` / `--tertiary`；便签身体 `--card` + `--label` 描边 |

## 6. 亮/暗模式

不适用：应用仅浅色单主题（`color-scheme: light`）。

## 7. 应用规则

1. 新代码禁止硬编码 `#hex` / `rgb()` 色值，统一引用 `base.css` 的 CSS 变量（如 `var(--blue)`、`var(--card)`）。
2. 新增颜色必须写入本文件令牌表并经用户确认；本次变更未新增颜色。
3. 颜色不得作为唯一信息载体：启用/停用、错误、状态均同时使用文字或图标/形状表达。
4. SVG 内联图形同样通过 CSS 变量着色（`fill: var(--...)` / `stroke: var(--...)`），不写死色值。

## 8. 未确认项 / 待清理硬编码

- 未确认项：无（本次未新增颜色令牌）。
- 存量硬编码：`base.css` 既有 `#fff`、`rgba(...)` 等基础样式为历史实现，不在本次变更范围；本次变更文件不新增硬编码色值。
