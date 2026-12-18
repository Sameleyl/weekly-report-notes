/** 全局唤出快捷键默认值（唯一常量：主进程、设置页与测试共用）。 */
export const DEFAULT_WIDGET_SHORTCUT = 'CommandOrControl+Alt+W'

const MODIFIER_SEGMENTS = new Set([
  'commandorcontrol',
  'cmdorctrl',
  'command',
  'cmd',
  'control',
  'ctrl',
  'alt',
  'option',
  'shift',
  'super',
  'meta',
  'win'
])

/**
 * 粗略判断字符串是否像合法的组合快捷键（仅前端录制提示用，最终以 Electron 注册结果为准）。
 * 非空串必须包含至少一个修饰键片段与一个非修饰键片段。
 */
export function isAcceleratorLike(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  const segments = trimmed
    .split('+')
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
  if (segments.length < 2) return false
  const hasModifier = segments.some((segment) => MODIFIER_SEGMENTS.has(segment.toLowerCase()))
  const hasKey = segments.some((segment) => !MODIFIER_SEGMENTS.has(segment.toLowerCase()))
  return hasModifier && hasKey
}
