import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedCampaign, isCampaign } from '../actions/campaign.js'
import {
    HydratedAnswerPlayer,
    HydratedAskPlayer,
    HydratedDeclineOffer,
    isAnswerPlayer,
    isAskPlayer,
    isDeclineOffer
} from '../actions/deals.js'
import {
    HydratedChooseLoyalty,
    HydratedDeclareLoyalties,
    isChooseLoyalty,
    isDeclareLoyalties
} from '../actions/loyalty.js'
import {
    HydratedAssassinate,
    HydratedBribe,
    HydratedBuyGift,
    HydratedCommerce,
    HydratedCounterEspionage,
    HydratedGiveRupees,
    HydratedTax,
    HydratedTravel,
    isAssassinate,
    isBribe,
    isBuyGift,
    isCommerce,
    isCounterEspionage,
    isGiveRupees,
    isTax,
    isTravel
} from '../actions/special.js'
import {
    HydratedBuyCard,
    HydratedDiscardCard,
    HydratedPlayCard,
    isBuyCard,
    isDiscardCard,
    isPlayCard
} from '../actions/standard.js'
import {
    HydratedKeepCards,
    HydratedLoseMinister,
    HydratedPayDebt,
    HydratedPlaceUnit,
    HydratedShedHand,
    HydratedTakeRupee,
    HydratedTrimTableau,
    isKeepCards,
    isLoseMinister,
    isPayDebt,
    isPlaceUnit,
    isShedHand,
    isTakeRupee,
    isTrimTableau
} from '../actions/tasks.js'
import {
    HydratedEndTurn,
    HydratedRefreshMarket,
    HydratedResolveTopple,
    isEndTurn,
    isRefreshMarket,
    isResolveTopple
} from '../actions/turn.js'
import { HydratedPaxGameState, type PaxProjectedState } from '../model/gameState.js'

export class PaxHydrator implements GameHydrator<PaxProjectedState, HydratedPaxGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isChooseLoyalty(data):
                return new HydratedChooseLoyalty(data)
            case isDiscardCard(data):
                return new HydratedDiscardCard(data)
            case isBuyCard(data):
                return new HydratedBuyCard(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isTravel(data):
                return new HydratedTravel(data)
            case isCounterEspionage(data):
                return new HydratedCounterEspionage(data)
            case isBribe(data):
                return new HydratedBribe(data)
            case isAssassinate(data):
                return new HydratedAssassinate(data)
            case isCommerce(data):
                return new HydratedCommerce(data)
            case isBuyGift(data):
                return new HydratedBuyGift(data)
            case isGiveRupees(data):
                return new HydratedGiveRupees(data)
            case isTax(data):
                return new HydratedTax(data)
            case isCampaign(data):
                return new HydratedCampaign(data)
            case isPlaceUnit(data):
                return new HydratedPlaceUnit(data)
            case isPayDebt(data):
                return new HydratedPayDebt(data)
            case isLoseMinister(data):
                return new HydratedLoseMinister(data)
            case isTakeRupee(data):
                return new HydratedTakeRupee(data)
            case isKeepCards(data):
                return new HydratedKeepCards(data)
            case isShedHand(data):
                return new HydratedShedHand(data)
            case isTrimTableau(data):
                return new HydratedTrimTableau(data)
            case isAskPlayer(data):
                return new HydratedAskPlayer(data)
            case isDeclineOffer(data):
                return new HydratedDeclineOffer(data)
            case isAnswerPlayer(data):
                return new HydratedAnswerPlayer(data)
            case isEndTurn(data):
                return new HydratedEndTurn(data)
            case isDeclareLoyalties(data):
                return new HydratedDeclareLoyalties(data)
            case isResolveTopple(data):
                return new HydratedResolveTopple(data)
            case isRefreshMarket(data):
                return new HydratedRefreshMarket(data)
            default:
                throw new Error('Unknown action type')
        }
    }

    hydrateState(state: PaxProjectedState): HydratedPaxGameState {
        return new HydratedPaxGameState(state)
    }
}
