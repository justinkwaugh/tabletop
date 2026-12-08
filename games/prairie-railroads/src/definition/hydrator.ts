import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedAwardShare, isAwardShare } from '../actions/awardShare.js'
import { HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import { HydratedBuildWesternBuild, isBuildWesternBuild } from '../actions/buildWesternBuild.js'
import { HydratedDrawCard, isDrawCard } from '../actions/drawCard.js'
import { HydratedFinalPayoff, isFinalPayoff } from '../actions/finalPayoff.js'
import { HydratedPayDividends, isPayDividends } from '../actions/payDividends.js'
import { HydratedOfferShare, isOfferShare } from '../actions/offerShare.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPlaceBid, isPlaceBid } from '../actions/placeBid.js'
import { HydratedPlayCard, isPlayCard } from '../actions/playCard.js'
import { HydratedRollGrowth, isRollGrowth } from '../actions/rollGrowth.js'
import { HydratedSkipAction, isSkipAction } from '../actions/skipAction.js'
import { HydratedChooseGrowth, isChooseGrowth } from '../actions/chooseGrowth.js'
import { HydratedDelegateBuild, isDelegateBuild } from '../actions/delegateBuild.js'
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
            case isBuildWesternBuild(data):
                return new HydratedBuildWesternBuild(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isDrawCard(data):
                return new HydratedDrawCard(data)
            case isRollGrowth(data):
                return new HydratedRollGrowth(data)
            case isChooseGrowth(data):
                return new HydratedChooseGrowth(data)
            case isDelegateBuild(data):
                return new HydratedDelegateBuild(data)
            case isOfferShare(data):
                return new HydratedOfferShare(data)
            case isSkipAction(data):
                return new HydratedSkipAction(data)
            case isPayDividends(data):
                return new HydratedPayDividends(data)
            case isFinalPayoff(data):
                return new HydratedFinalPayoff(data)
            case isAwardShare(data):
                return new HydratedAwardShare(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: PrairieProjectedState): HydratedPrairieGameState {
        return new HydratedPrairieGameState(state)
    }
}
