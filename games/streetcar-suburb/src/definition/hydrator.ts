import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedStreetcarGameState, StreetcarGameState } from '../model/gameState.js'
import { HydratedDrawLine, isDrawLine } from '../actions/drawLine.js'
import { HydratedRemoveHouse, isRemoveHouse } from '../actions/removeHouse.js'

export class StreetcarHydrator implements GameHydrator<
    StreetcarGameState,
    HydratedStreetcarGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        if (isDrawLine(data)) return new HydratedDrawLine(data)
        if (isRemoveHouse(data)) return new HydratedRemoveHouse(data)
        throw new Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: StreetcarGameState): HydratedStreetcarGameState {
        return new HydratedStreetcarGameState(state)
    }
}
