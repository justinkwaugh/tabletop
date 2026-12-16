import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import {
    HydratedEndTurn,
    HydratedMoveRestaurant,
    HydratedPlaceGarden,
    HydratedPlaceHouse,
    HydratedPlaceRestaurant,
    isEndTurn,
    isMoveRestaurant,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceRestaurant
} from '../actions/building.js'
import { HydratedPlaceCampaign, isPlaceCampaign } from '../actions/marketing.js'
import {
    HydratedCleanUp,
    HydratedPaySalaries,
    HydratedRunCampaigns,
    HydratedServeDinner,
    HydratedStoreGoods,
    isCleanUp,
    isPaySalaries,
    isRunCampaigns,
    isServeDinner,
    isStoreGoods
} from '../actions/rounds.js'
import {
    HydratedChooseReserve,
    HydratedPassFirstRestaurant,
    HydratedPlaceFirstRestaurant,
    isChooseReserve,
    isPassFirstRestaurant,
    isPlaceFirstRestaurant
} from '../actions/setup.js'
import { HydratedHire, HydratedTrain, isHire, isTrain } from '../actions/staff.js'
import {
    HydratedChooseOrder,
    HydratedOpenStructures,
    HydratedSubmitStructure,
    isChooseOrder,
    isOpenStructures,
    isSubmitStructure
} from '../actions/structure.js'
import {
    HydratedCollectDrinks,
    HydratedProduce,
    isCollectDrinks,
    isProduce
} from '../actions/supplies.js'
import { HydratedFoodChainGameState, type FoodChainProjectedState } from '../model/gameState.js'

export class FoodChainHydrator implements GameHydrator<
    FoodChainProjectedState,
    HydratedFoodChainGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceFirstRestaurant(data):
                return new HydratedPlaceFirstRestaurant(data)
            case isPassFirstRestaurant(data):
                return new HydratedPassFirstRestaurant(data)
            case isChooseReserve(data):
                return new HydratedChooseReserve(data)
            case isSubmitStructure(data):
                return new HydratedSubmitStructure(data)
            case isOpenStructures(data):
                return new HydratedOpenStructures(data)
            case isChooseOrder(data):
                return new HydratedChooseOrder(data)
            case isHire(data):
                return new HydratedHire(data)
            case isTrain(data):
                return new HydratedTrain(data)
            case isPlaceCampaign(data):
                return new HydratedPlaceCampaign(data)
            case isProduce(data):
                return new HydratedProduce(data)
            case isCollectDrinks(data):
                return new HydratedCollectDrinks(data)
            case isPlaceHouse(data):
                return new HydratedPlaceHouse(data)
            case isPlaceGarden(data):
                return new HydratedPlaceGarden(data)
            case isPlaceRestaurant(data):
                return new HydratedPlaceRestaurant(data)
            case isMoveRestaurant(data):
                return new HydratedMoveRestaurant(data)
            case isEndTurn(data):
                return new HydratedEndTurn(data)
            case isServeDinner(data):
                return new HydratedServeDinner(data)
            case isPaySalaries(data):
                return new HydratedPaySalaries(data)
            case isRunCampaigns(data):
                return new HydratedRunCampaigns(data)
            case isStoreGoods(data):
                return new HydratedStoreGoods(data)
            case isCleanUp(data):
                return new HydratedCleanUp(data)
            default:
                throw new Error('Unknown action type')
        }
    }

    hydrateState(state: FoodChainProjectedState): HydratedFoodChainGameState {
        return new HydratedFoodChainGameState(state)
    }
}
