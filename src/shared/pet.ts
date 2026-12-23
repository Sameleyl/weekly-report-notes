import type { PetBubbleMode } from './types'

/** 宠物子系统持久化主键。 */
export const PET_SUBSYSTEM_STATE_KEY = 'pet_subsystem_state'
/** 旧浮标位置键（迁移后删除）。 */
export const PET_LEGACY_PET_STATE_KEY = 'widget_pet_state'
/** 桌面卡片状态键（迁移只读一次，保留给卡片独占）。 */
export const WIDGET_STATE_KEY = 'widget_state'

/** 默认宠物包 id。 */
export const PET_DEFAULT_PACK_ID = 'default-fish'
/** 默认宠物包显示名称。 */
export const PET_DEFAULT_PACK_NAME = 'dsh-pet 默认鱼'
/** 宠物默认宽度（DIP）；取自 dsh-pet 默认宠物配置 `pets[0].size = 462`，高度按 9/16 画布比例。 */
export const PET_DEFAULT_SIZE = 462
/** 多开上限。 */
export const PET_MAX_INSTANCES = 3
/** 左键清单最多展示条数。 */
export const PET_CHECKLIST_LIMIT = 5
/** 指针拖拽判定阈值（像素位移）。 */
export const PET_DRAG_THRESHOLD = 4
/** 气泡模式默认值。 */
export const PET_DEFAULT_BUBBLE_MODE: PetBubbleMode = 'always'
/** 默认位置距主屏右上边距（DIP）。 */
export const PET_DEFAULT_POSITION_INSET = 24
