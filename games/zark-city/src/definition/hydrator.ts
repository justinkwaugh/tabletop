import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedZarkCityGameState, type ZarkCityProjectedState } from '../model/gameState.js'
import { HydratedBid, isBid } from '../actions/bid.js'
import { HydratedRevealBids, isRevealBids } from '../actions/revealBids.js'
import { HydratedPlaceStarter, isPlaceStarter } from '../actions/placeStarter.js'
import { HydratedDrawCard, isDrawCard } from '../actions/drawCard.js'
import { HydratedDrawMore, isDrawMore } from '../actions/drawMore.js'
import { HydratedGrow, isGrow } from '../actions/grow.js'
import { HydratedSpawn, isSpawn } from '../actions/spawn.js'
import { HydratedBuild, isBuild } from '../actions/build.js'
import { HydratedMove, isMove } from '../actions/move.js'
import { HydratedAttack, isAttack } from '../actions/attack.js'
import { HydratedFly, isFly } from '../actions/fly.js'
import { HydratedHatch, isHatch } from '../actions/hatch.js'
import { HydratedDiscard, isDiscard } from '../actions/discard.js'

export class ZarkCityHydrator implements GameHydrator<
    ZarkCityProjectedState,
    HydratedZarkCityGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isBid(data):
                return new HydratedBid(data)
            case isRevealBids(data):
                return new HydratedRevealBids(data)
            case isPlaceStarter(data):
                return new HydratedPlaceStarter(data)
            case isDrawCard(data):
                return new HydratedDrawCard(data)
            case isDrawMore(data):
                return new HydratedDrawMore(data)
            case isGrow(data):
                return new HydratedGrow(data)
            case isSpawn(data):
                return new HydratedSpawn(data)
            case isBuild(data):
                return new HydratedBuild(data)
            case isMove(data):
                return new HydratedMove(data)
            case isAttack(data):
                return new HydratedAttack(data)
            case isFly(data):
                return new HydratedFly(data)
            case isHatch(data):
                return new HydratedHatch(data)
            case isDiscard(data):
                return new HydratedDiscard(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: ZarkCityProjectedState): HydratedZarkCityGameState {
        return new HydratedZarkCityGameState(state)
    }
}
