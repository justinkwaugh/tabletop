import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedAwardShare, isAwardShare } from '../actions/awardShare.js'
import { HydratedCapitalize, isCapitalize } from '../actions/capitalize.js'
import { HydratedDevelop, isDevelop } from '../actions/develop.js'
import { HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import {
    HydratedCompleteExpansion,
    HydratedEndExpansion,
    isCompleteExpansion,
    isEndExpansion
} from '../actions/endExpansion.js'
import { HydratedExpand, isExpand } from '../actions/expand.js'
import { HydratedOpenWabash, isOpenWabash } from '../actions/openWabash.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPayChicagoDividend, isPayChicagoDividend } from '../actions/payChicagoDividend.js'
import {
    HydratedPayGeneralDividends,
    isPayGeneralDividends
} from '../actions/payGeneralDividends.js'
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
            case isExpand(data):
                return new HydratedExpand(data)
            case isBuildTrack(data):
                return new HydratedBuildTrack(data)
            case isEndExpansion(data):
                return new HydratedEndExpansion(data)
            case isCompleteExpansion(data):
                return new HydratedCompleteExpansion(data)
            case isAwardShare(data):
                return new HydratedAwardShare(data)
            case isPayChicagoDividend(data):
                return new HydratedPayChicagoDividend(data)
            case isOpenWabash(data):
                return new HydratedOpenWabash(data)
            case isPayGeneralDividends(data):
                return new HydratedPayGeneralDividends(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: WabashGameState): HydratedWabashGameState {
        return new HydratedWabashGameState(state)
    }
}
