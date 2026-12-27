import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { HydratedPlaceFirstCity, isPlaceFirstCity } from '../actions/firstCity.js'
import {
    HydratedBuild,
    isBuild,
    HydratedManBuilding,
    isManBuilding,
    HydratedRecallMan,
    isRecallMan,
    HydratedClearGraves,
    isClearGraves,
    HydratedRazeCathedral,
    isRazeCathedral,
    HydratedRearrange,
    isRearrange,
    HydratedTradeWithBank,
    isTradeWithBank
} from '../actions/cityBuilding.js'
import {
    HydratedOfferTrade,
    isOfferTrade,
    HydratedWithdrawOffer,
    isWithdrawOffer,
    HydratedAcceptOffer,
    isAcceptOffer,
    HydratedDeclineOffer,
    isDeclineOffer,
    HydratedFinishCities,
    isFinishCities
} from '../actions/trading.js'
import {
    HydratedBuildProducer,
    isBuildProducer,
    HydratedBuildInn,
    isBuildInn,
    HydratedBuildCity,
    isBuildCity,
    HydratedCleanLand,
    isCleanLand,
    HydratedEndFieldTurn,
    isEndFieldTurn
} from '../actions/fieldwork.js'
import {
    HydratedStoreGoods,
    isStoreGoods,
    HydratedPlaceGraves,
    isPlaceGraves,
    HydratedPlacePollution,
    isPlacePollution
} from '../actions/burdens.js'
import { HydratedOrderHarvest, isOrderHarvest } from '../actions/orderHarvest.js'
import {
    HydratedExplore,
    isExplore,
    HydratedSkipExploring,
    isSkipExploring
} from '../actions/exploring.js'
import {
    HydratedStartRound,
    isStartRound,
    HydratedRevealCities,
    isRevealCities,
    HydratedSetOrderOfPlay,
    isSetOrderOfPlay,
    HydratedSpoilGoods,
    isSpoilGoods,
    HydratedHarvest,
    isHarvest,
    HydratedSufferFamine,
    isSufferFamine,
    HydratedRaiseFamine,
    isRaiseFamine,
    HydratedCheckVictory,
    isCheckVictory
} from '../actions/rounds.js'
import { HydratedAntiquityGameState, type AntiquityProjectedState } from '../model/gameState.js'

export class AntiquityHydrator implements GameHydrator<
    AntiquityProjectedState,
    HydratedAntiquityGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceFirstCity(data):
                return new HydratedPlaceFirstCity(data)
            case isBuild(data):
                return new HydratedBuild(data)
            case isManBuilding(data):
                return new HydratedManBuilding(data)
            case isRecallMan(data):
                return new HydratedRecallMan(data)
            case isClearGraves(data):
                return new HydratedClearGraves(data)
            case isRazeCathedral(data):
                return new HydratedRazeCathedral(data)
            case isRearrange(data):
                return new HydratedRearrange(data)
            case isTradeWithBank(data):
                return new HydratedTradeWithBank(data)
            case isOfferTrade(data):
                return new HydratedOfferTrade(data)
            case isWithdrawOffer(data):
                return new HydratedWithdrawOffer(data)
            case isAcceptOffer(data):
                return new HydratedAcceptOffer(data)
            case isDeclineOffer(data):
                return new HydratedDeclineOffer(data)
            case isFinishCities(data):
                return new HydratedFinishCities(data)
            case isBuildProducer(data):
                return new HydratedBuildProducer(data)
            case isBuildInn(data):
                return new HydratedBuildInn(data)
            case isBuildCity(data):
                return new HydratedBuildCity(data)
            case isCleanLand(data):
                return new HydratedCleanLand(data)
            case isEndFieldTurn(data):
                return new HydratedEndFieldTurn(data)
            case isStoreGoods(data):
                return new HydratedStoreGoods(data)
            case isPlaceGraves(data):
                return new HydratedPlaceGraves(data)
            case isPlacePollution(data):
                return new HydratedPlacePollution(data)
            case isOrderHarvest(data):
                return new HydratedOrderHarvest(data)
            case isExplore(data):
                return new HydratedExplore(data)
            case isSkipExploring(data):
                return new HydratedSkipExploring(data)
            case isStartRound(data):
                return new HydratedStartRound(data)
            case isRevealCities(data):
                return new HydratedRevealCities(data)
            case isSetOrderOfPlay(data):
                return new HydratedSetOrderOfPlay(data)
            case isSpoilGoods(data):
                return new HydratedSpoilGoods(data)
            case isHarvest(data):
                return new HydratedHarvest(data)
            case isSufferFamine(data):
                return new HydratedSufferFamine(data)
            case isRaiseFamine(data):
                return new HydratedRaiseFamine(data)
            case isCheckVictory(data):
                return new HydratedCheckVictory(data)
            default:
                throw Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: AntiquityProjectedState): HydratedAntiquityGameState {
        return new HydratedAntiquityGameState(state)
    }
}
