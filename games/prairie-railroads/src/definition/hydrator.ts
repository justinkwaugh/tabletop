import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedPrairieGameState, type PrairieProjectedState } from '../model/gameState.js'

export class PrairieHydrator implements GameHydrator<
    PrairieProjectedState,
    HydratedPrairieGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        throw new Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: PrairieProjectedState): HydratedPrairieGameState {
        return new HydratedPrairieGameState(state)
    }
}
