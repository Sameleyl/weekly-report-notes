# Coding Assumptions — shortcut-pet-reminder-redesign（前端渲染层续接）

> 日期：2026-12-18

| # | 依据 | 假设值 | 影响文件 | 验证方式 | 调整点 |
| --- | --- | --- | --- | --- | --- |
| 1 | `contracts.md §2.4` 允许空 `fireTimes`；`@6.3` 编辑器默认值 | 新增规则默认 `fireTimes=[]`，保存后提示不会触发，不阻止保存 | `ReminderRuleEditor.vue`、`ReminderRulesSection.vue` | 共享校验单测与人工清单 MV-RM-10 | 若产品改口径为必须至少 1 个时点，修改 `src/shared/reminderRule.ts` 与 UI 提示 |
| 2 | `contracts.md §6.1` 未要求新增渲染层提示条样式 | 新增组件使用 scoped CSS 并仅引用 `base.css` 既有 CSS 变量令牌，不扩展令牌表 | `ReminderRuleEditor.vue`、`ReminderRulesSection.vue`、`PetMascot.vue`、`SettingsPage.vue` | `fe-self-check` 颜色维度与 grep 硬编码检查 | 如后续统一设计系统，可迁移至公共类 |
| 3 | `design.md §6.4.3` 未要求角标必须显示数量 | `PetMascot` 可选 `count` 在 `hasOpen` 且 `count>0` 时显示数量角标（>99 显示 `99+`），否则仅状态点 | `PetMascot.vue`、`PetView.vue` | 人工清单 MV-PET-07 | 如需改为文字角标/不显示数量，仅改 `PetMascot.vue` |

- 无未知常量/枚举/配置键假设。
