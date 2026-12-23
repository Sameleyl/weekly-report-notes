import { handle } from '../handle'
import {
  validatePetDrag,
  validatePetIntent,
  validatePetSetIgnoreMouse,
  validatePetSnapshot
} from '../validate'
import type { PetWindowManager } from '../../pet/PetWindowManager'
import type { PetDirector } from '../../pet/director/PetDirector'

export interface PetChannelDeps {
  manager: PetWindowManager
  director: PetDirector
}

export function registerPetChannels(deps: PetChannelDeps): void {
  handle('pet:getSnapshot', validatePetSnapshot, (input) => deps.manager.getSnapshot(input.instanceId))
  handle('pet:setIgnoreMouse', validatePetSetIgnoreMouse, (input) =>
    deps.manager.setIgnoreMouse(input.instanceId, input.ignore)
  )
  handle('pet:drag', validatePetDrag, (input) =>
    deps.manager.handleDrag(input.instanceId, {
      phase: input.phase,
      screenX: input.screenX,
      screenY: input.screenY
    })
  )
  handle('pet:intent', validatePetIntent, (input) => deps.director.handleIntent(input))
}
