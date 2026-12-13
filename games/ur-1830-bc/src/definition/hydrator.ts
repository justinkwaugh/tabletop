import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import {
    HydratedAcquireNation,
    HydratedBidForNation,
    HydratedDeclineNation,
    HydratedEndPassRound,
    HydratedGrantPrimogeniture,
    HydratedOfferForNation,
    HydratedPassNations,
    HydratedSettleNation,
    isAcquireNation,
    isBidForNation,
    isDeclineNation,
    isEndPassRound,
    isGrantPrimogeniture,
    isOfferForNation,
    isPassNations,
    isSettleNation
} from '../actions/nations.js'
import {
    HydratedBidPrimogeniture,
    HydratedBuyLand,
    HydratedEndSettlement,
    HydratedEndSettlementTurn,
    HydratedPassSettlement,
    HydratedSellLand,
    HydratedUseDer,
    isBidPrimogeniture,
    isBuyLand,
    isEndSettlement,
    isEndSettlementTurn,
    isPassSettlement,
    isSellLand,
    isUseDer
} from '../actions/settlement.js'
import {
    HydratedAnswerRequest,
    HydratedBuyCard,
    HydratedDigCanal,
    HydratedDissolveBarahshum,
    HydratedDissolveCalah,
    HydratedEndStateTurn,
    HydratedKeepBarahshum,
    HydratedPayTribute,
    HydratedProposeAssimilation,
    HydratedRevolt,
    HydratedSkipEridu,
    isAnswerRequest,
    isBuyCard,
    isDigCanal,
    isDissolveBarahshum,
    isDissolveCalah,
    isEndStateTurn,
    isKeepBarahshum,
    isPayTribute,
    isProposeAssimilation,
    isRevolt,
    isSkipEridu
} from '../actions/development.js'
import {
    HydratedCollectHarvests,
    HydratedDistributeWater,
    HydratedFlowWater,
    HydratedRaisePrices,
    HydratedUseHarvest,
    isCollectHarvests,
    isDistributeWater,
    isFlowWater,
    isRaisePrices,
    isUseHarvest
} from '../actions/rain.js'
import {
    HydratedSetAutopass,
    HydratedStopAutopass,
    isSetAutopass,
    isStopAutopass
} from '../actions/autopass.js'
import { HydratedUrGameState, type UrGameState } from '../model/gameState.js'

export class UrHydrator implements GameHydrator<UrGameState, HydratedUrGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isAcquireNation(data):
                return new HydratedAcquireNation(data)
            case isOfferForNation(data):
                return new HydratedOfferForNation(data)
            case isPassNations(data):
                return new HydratedPassNations(data)
            case isBidForNation(data):
                return new HydratedBidForNation(data)
            case isDeclineNation(data):
                return new HydratedDeclineNation(data)
            case isSettleNation(data):
                return new HydratedSettleNation(data)
            case isEndPassRound(data):
                return new HydratedEndPassRound(data)
            case isGrantPrimogeniture(data):
                return new HydratedGrantPrimogeniture(data)
            case isBuyLand(data):
                return new HydratedBuyLand(data)
            case isSellLand(data):
                return new HydratedSellLand(data)
            case isUseDer(data):
                return new HydratedUseDer(data)
            case isBidPrimogeniture(data):
                return new HydratedBidPrimogeniture(data)
            case isPassSettlement(data):
                return new HydratedPassSettlement(data)
            case isEndSettlementTurn(data):
                return new HydratedEndSettlementTurn(data)
            case isEndSettlement(data):
                return new HydratedEndSettlement(data)
            case isSetAutopass(data):
                return new HydratedSetAutopass(data)
            case isStopAutopass(data):
                return new HydratedStopAutopass(data)
            case isPayTribute(data):
                return new HydratedPayTribute(data)
            case isDigCanal(data):
                return new HydratedDigCanal(data)
            case isSkipEridu(data):
                return new HydratedSkipEridu(data)
            case isDissolveBarahshum(data):
                return new HydratedDissolveBarahshum(data)
            case isKeepBarahshum(data):
                return new HydratedKeepBarahshum(data)
            case isBuyCard(data):
                return new HydratedBuyCard(data)
            case isDissolveCalah(data):
                return new HydratedDissolveCalah(data)
            case isProposeAssimilation(data):
                return new HydratedProposeAssimilation(data)
            case isAnswerRequest(data):
                return new HydratedAnswerRequest(data)
            case isEndStateTurn(data):
                return new HydratedEndStateTurn(data)
            case isRevolt(data):
                return new HydratedRevolt(data)
            case isFlowWater(data):
                return new HydratedFlowWater(data)
            case isDistributeWater(data):
                return new HydratedDistributeWater(data)
            case isCollectHarvests(data):
                return new HydratedCollectHarvests(data)
            case isUseHarvest(data):
                return new HydratedUseHarvest(data)
            case isRaisePrices(data):
                return new HydratedRaisePrices(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: UrGameState): HydratedUrGameState {
        return new HydratedUrGameState(state)
    }
}
