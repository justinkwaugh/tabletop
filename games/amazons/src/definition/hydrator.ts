import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedAmazonsGameState, AmazonsGameState } from '../model/gameState.js'
import { HydratedMoveAmazon, isMoveAmazon } from '../actions/moveAmazon.js'
import { HydratedShootArrow, isShootArrow } from '../actions/shootArrow.js'
import { HydratedSwapColors, isSwapColors } from '../actions/swapColors.js'

export class AmazonsHydrator implements GameHydrator<AmazonsGameState, HydratedAmazonsGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isMoveAmazon(data):
                return new HydratedMoveAmazon(data)
            case isShootArrow(data):
                return new HydratedShootArrow(data)
            case isSwapColors(data):
                return new HydratedSwapColors(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: AmazonsGameState): HydratedAmazonsGameState {
        return new HydratedAmazonsGameState(state)
    }
}
