import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import {
    HydratedBuildMonument,
    HydratedEndTurn,
    HydratedPlaceCraftsman,
    HydratedRaiseMonument,
    isBuildMonument,
    isEndTurn,
    isPlaceCraftsman,
    isRaiseMonument
} from '../actions/building.js'
import {
    HydratedChooseGod,
    HydratedChooseSpecialist,
    HydratedSetPrices,
    HydratedUseSpecialist,
    isChooseGod,
    isChooseSpecialist,
    isSetPrices,
    isUseSpecialist
} from '../actions/cards.js'
import { HydratedBid, HydratedPassBid, isBid, isPassBid } from '../actions/generosity.js'
import {
    HydratedCollectRevenues,
    HydratedCompareMythologies,
    isCollectRevenues,
    isCompareMythologies
} from '../actions/rounds.js'
import { HydratedPlaceFirstMonument, isPlaceFirstMonument } from '../actions/setup.js'
import { HydratedZimbabweGameState, type ZimbabweGameState } from '../model/gameState.js'

export class ZimbabweHydrator implements GameHydrator<
    ZimbabweGameState,
    HydratedZimbabweGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceFirstMonument(data):
                return new HydratedPlaceFirstMonument(data)
            case isBid(data):
                return new HydratedBid(data)
            case isPassBid(data):
                return new HydratedPassBid(data)
            case isChooseGod(data):
                return new HydratedChooseGod(data)
            case isChooseSpecialist(data):
                return new HydratedChooseSpecialist(data)
            case isUseSpecialist(data):
                return new HydratedUseSpecialist(data)
            case isSetPrices(data):
                return new HydratedSetPrices(data)
            case isBuildMonument(data):
                return new HydratedBuildMonument(data)
            case isPlaceCraftsman(data):
                return new HydratedPlaceCraftsman(data)
            case isRaiseMonument(data):
                return new HydratedRaiseMonument(data)
            case isEndTurn(data):
                return new HydratedEndTurn(data)
            case isCollectRevenues(data):
                return new HydratedCollectRevenues(data)
            case isCompareMythologies(data):
                return new HydratedCompareMythologies(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: ZimbabweGameState): HydratedZimbabweGameState {
        return new HydratedZimbabweGameState(state)
    }
}
