import { describe, expect, it } from 'vitest'
import { AppError, ERROR_CODES } from '../../src/shared/errors'
import {
  validatePetBubbleMode,
  validatePetDrag,
  validatePetIntent,
  validatePetPack,
  validatePetSetIgnoreMouse,
  validatePetSnapshot
} from '../../src/main/ipc/validate'

function expectValidationError(fn: () => unknown): void {
  try {
    fn()
    throw new Error('expected validation error')
  } catch (error) {
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe(ERROR_CODES.VALIDATION_001)
  }
}

describe('pet 校验器', () => {
  it('validatePetSnapshot 合法透传/非法抛错', () => {
    expect(validatePetSnapshot({ instanceId: 'pet-1' })).toEqual({ instanceId: 'pet-1' })
    expectValidationError(() => validatePetSnapshot({}))
    expectValidationError(() => validatePetSnapshot({ instanceId: 1 }))
  })

  it('validatePetSetIgnoreMouse 合法透传/非法抛错', () => {
    expect(validatePetSetIgnoreMouse({ instanceId: 'pet-1', ignore: true })).toEqual({
      instanceId: 'pet-1',
      ignore: true
    })
    expectValidationError(() => validatePetSetIgnoreMouse({ instanceId: 'pet-1', ignore: 'yes' }))
  })

  it('validatePetDrag 校验 phase 枚举与有限坐标', () => {
    expect(validatePetDrag({ instanceId: 'pet-1', phase: 'move', screenX: 1, screenY: 2 })).toEqual({
      instanceId: 'pet-1',
      phase: 'move',
      screenX: 1,
      screenY: 2
    })
    expectValidationError(() => validatePetDrag({ instanceId: 'pet-1', phase: 'fly', screenX: 1, screenY: 2 }))
    expectValidationError(() =>
      validatePetDrag({ instanceId: 'pet-1', phase: 'move', screenX: Number.NaN, screenY: 2 })
    )
    expectValidationError(() =>
      validatePetDrag({ instanceId: 'pet-1', phase: 'move', screenX: 1, screenY: Number.POSITIVE_INFINITY })
    )
  })

  it('validatePetIntent 校验 type 枚举与 toggle-todo 必带 todoId', () => {
    expect(validatePetIntent({ instanceId: 'pet-1', type: 'left-click' })).toEqual({
      instanceId: 'pet-1',
      type: 'left-click'
    })
    expect(validatePetIntent({ instanceId: 'pet-1', type: 'toggle-todo', todoId: 't1' })).toEqual({
      instanceId: 'pet-1',
      type: 'toggle-todo',
      todoId: 't1'
    })
    expect(validatePetIntent({ instanceId: 'pet-1', type: 'menu-dock-right' }).type).toBe('menu-dock-right')
    expectValidationError(() => validatePetIntent({ instanceId: 'pet-1', type: 'unknown' }))
    expectValidationError(() => validatePetIntent({ instanceId: 'pet-1', type: 'toggle-todo' }))
  })

  it('validatePetPack 校验非空 packId', () => {
    expect(validatePetPack({ packId: ' default-fish ' })).toEqual({ packId: 'default-fish' })
    expectValidationError(() => validatePetPack({}))
    expectValidationError(() => validatePetPack({ packId: '   ' }))
  })

  it('validatePetBubbleMode 校验枚举', () => {
    expect(validatePetBubbleMode({ mode: 'always' })).toEqual({ mode: 'always' })
    expect(validatePetBubbleMode({ mode: 'occasional' })).toEqual({ mode: 'occasional' })
    expectValidationError(() => validatePetBubbleMode({ mode: 'sometimes' }))
    expectValidationError(() => validatePetBubbleMode({}))
  })
})
