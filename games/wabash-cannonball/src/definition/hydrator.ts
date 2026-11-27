import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedAwardShare, isAwardShare } from '../actions/awardShare.js'
import { HydratedCapitalize, isCapitalize } from '../actions/capitalize.js'
import { HydratedDevelop, isDevelop } from '../actions/develop.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPlaceBid, isPlaceBid } from '../actions/placeBid.js'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'

export class WabashHydrator implements GameHydrator<WabashGameState, HydratedWabashGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceBid(data):
                return new HydratedPlaceBid(data)
            case isPassBid(data):
                return new HydratedPassBid(data)
            case isCapitalize(data):
                return new HydratedCapitalize(data)
            case isDevelop(data):
                return new HydratedDevelop(data)
            case isAwardShare(data):
                return new HydratedAwardShare(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: WabashGameState): HydratedWabashGameState {
        return new HydratedWabashGameState(state)
    }
}
