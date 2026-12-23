# 单元测试用例清单 — desktop-pet-subsystem

> 测试源码：`tests/unit/*.spec.ts`（长期回归）。执行命令：`npm test`。

| 文件 | 覆盖点 |
|---|---|
| `tests/unit/petPhysics.spec.ts` | 可见区回退（含显示器断开）、clamp、甩抛边界反弹、跨屏、静止归零、NaN/Infinity 安全值 |
| `tests/unit/petStateMachine.spec.ts` | 常规态推导、单槽互斥、提醒锁定拒绝低优先级（含 force）、release 恢复、celebrate 结束回常规、气泡冷却、tryAcquireLower |
| `tests/unit/petBubblePolicy.spec.ts` | 五项文案（含无待办/多条逾期/提醒）、禁止旧语义断言、always/occasional、冷却、提醒锁定拒绝、完成反馈优先级 |
| `tests/unit/petStateStore.spec.ts` | 默认状态、旧 key 迁移并删除 `widget_pet_state`、保留 `widget_state`、重复迁移幂等、损坏回退、超 3 只截断、非法字段回退、save/读取 |
| `tests/unit/petPackManifest.spec.ts` | manifest 结构校验、alphaMask、目录缺失默认回退、损坏/非法目录忽略 |
| `tests/unit/petDirector.spec.ts` | 提醒锁定与恢复、完成反馈/庆祝/新增打断、清单排序与截断、无待办安全返回、toggle-todo 调用与异常、菜单占位无副作用、hide/add/quit、未知实例错误、语义映射回退 |
| `tests/unit/petValidate.spec.ts` | 六个校验器合法透传与非法输入 `ERR_VALIDATION_001` |
| `tests/unit/widgetWindow.spec.ts` | 卡片默认状态、启动恢复、隐藏、宽度/不透明度/置顶持久化、位置仅写 `widget_state`、无 `form` 字段 |
