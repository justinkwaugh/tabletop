import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPlaceBid, isPlaceBid } from '../actions/placeBid.js'
import { HydratedPrairieGameState, type PrairieProjectedState } from '../model/gameState.js'

export class PrairieHydrator implements GameHydrator<
    PrairieProjectedState,
    HydratedPrairieGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceBid(data):
                return new HydratedPlaceBid(data)
            case isPassBid(data):
                return new HydratedPassBid(data)
            case isBuildTrack(data):
                return new HydratedBuildTrack(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: PrairieProjectedState): HydratedPrairieGameState {
        return new HydratedPrairieGameState(state)
    }
}
