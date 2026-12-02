import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedTakGameState, TakGameState } from '../model/gameState.js'
import { HydratedPlacePiece, isPlacePiece } from '../actions/placePiece.js'
import { HydratedMoveStack, isMoveStack } from '../actions/moveStack.js'

export class TakHydrator implements GameHydrator<TakGameState, HydratedTakGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlacePiece(data):
                return new HydratedPlacePiece(data)
            case isMoveStack(data):
                return new HydratedMoveStack(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: TakGameState): HydratedTakGameState {
        return new HydratedTakGameState(state)
    }
}
