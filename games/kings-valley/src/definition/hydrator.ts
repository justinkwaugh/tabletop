import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedKingsValleyGameState, KingsValleyGameState } from '../model/gameState.js'
import { HydratedMovePiece, isMovePiece } from '../actions/movePiece.js'
import { HydratedPushPillar, isPushPillar } from '../actions/pushPillar.js'

export class KingsValleyHydrator implements GameHydrator<
    KingsValleyGameState,
    HydratedKingsValleyGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        if (isMovePiece(data)) return new HydratedMovePiece(data)
        if (isPushPillar(data)) return new HydratedPushPillar(data)
        throw new Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: KingsValleyGameState): HydratedKingsValleyGameState {
        return new HydratedKingsValleyGameState(state)
    }
}
