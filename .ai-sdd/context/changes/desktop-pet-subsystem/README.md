<!--
【文档说明】
承载内容：desktop-pet-subsystem change 专属上下文入口，列出本 change 的补充设计约束、需求澄清与原型说明。
适用范围：仅处理同名 OpenSpec change（desktop-pet-subsystem）时加载；proposal/specs/design/tasks/apply 按需使用。
填充指引：由 `.ai-sdd/requirements/desktop-pet-subsystem/discover-2026-12-22.md` 经 context-update 注入；后续补充按需追加。
加载建议：进入同名 change 后先读本 README，再按阶段和问题加载具体文件。
-->
# desktop-pet-subsystem 专属上下文 README

> 本目录只存放 `desktop-pet-subsystem` 的专属事实，不得提升为全局通用事实。

## 文件清单与加载策略

| 文件 | 内容 | 加载时机 |
|------|------|----------|
| `补充设计约束（design-constraints）.md` | 本 change 的设计/实现约束决策（D-01~D-18） | 进入 proposal / specs / design / tasks 阶段时加载 |
| `补充需求澄清（requirements-clarification）.md` | 本 change 的模糊点澄清结论（C-01~C-12） | 进入 proposal / specs 阶段时加载 |
| `prototype/README.md` | 原型说明（无本地原型，参考 dsh-pet 实现） | 涉及界面/交互设计时按需加载 |

## 强制门禁

- 只在处理同名 change 时加载本目录内容。
- change 专属上下文优先级高于通用结构，但不能覆盖用户当前明确说明。
- 若与源码、API Registry、GitNexus 或用户说明冲突，必须记录冲突并暂停写确定结论。

## 推荐加载顺序

1. 先读本 README，确认本 change 的专属资料范围。
2. 再按当前阶段和问题加载 `补充设计约束`、`补充需求澄清`、`prototype`。
3. 最后结合通用 context 和源码证据形成设计或实现结论。

## 延迟加载建议

- 未命中当前问题的专属资料不要预加载。
- 涉及具体状态/动画映射、IPC 契约时，先核对 dsh-pet 仓库与本项目源码证据。

## 停止继续加载建议

- 当前问题已找到直接证据后停止继续展开无关文件。
- 进入 apply 后，只保留与当前任务直接相关的专属约束。

## 来源

`.ai-sdd/requirements/desktop-pet-subsystem/discover-2026-12-22.md`（2026-12-22，状态：已确认）
