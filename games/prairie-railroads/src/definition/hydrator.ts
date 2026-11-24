import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedPrairieGameState, type PrairieGameState } from '../model/gameState.js'

export class PrairieHydrator implements GameHydrator<PrairieGameState, HydratedPrairieGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        throw new Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: PrairieGameState): HydratedPrairieGameState {
        return new HydratedPrairieGameState(state)
    }
}
