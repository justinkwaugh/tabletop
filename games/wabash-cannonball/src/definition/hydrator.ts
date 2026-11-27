import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'

export class WabashHydrator implements GameHydrator<WabashGameState, HydratedWabashGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        throw new Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: WabashGameState): HydratedWabashGameState {
        return new HydratedWabashGameState(state)
    }
}
