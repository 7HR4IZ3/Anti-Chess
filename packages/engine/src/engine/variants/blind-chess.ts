import type { GameState, MoveSubmitAction } from '@chess/shared'

import { classicRulesModule } from './classic'
import type { RulesModule, VariantMoveValidationResult } from './types'

export const blindChessRulesModule: RulesModule = {
  variant: 'blindChess',
  validateMove(
    state: GameState,
    action: MoveSubmitAction
  ): VariantMoveValidationResult {
    return classicRulesModule.validateMove(state, action)
  },
}
