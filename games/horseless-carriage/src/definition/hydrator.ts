import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import {
    HydratedSubmitBuild,
    isSubmitBuild,
    HydratedWithdrawBuild,
    isWithdrawBuild,
    HydratedFinishBuild,
    isFinishBuild,
    HydratedReturnBuild,
    isReturnBuild
} from '../actions/building.js'
import {
    HydratedPlayCard,
    isPlayCard,
    HydratedGrowDemand,
    isGrowDemand,
    HydratedOpenMarket,
    isOpenMarket
} from '../actions/cards.js'
import {
    HydratedSetFocus,
    isSetFocus,
    HydratedPassFocus,
    isPassFocus,
    HydratedSettleFocus,
    isSettleFocus
} from '../actions/focus.js'
import { HydratedAdvanceResearch, isAdvanceResearch } from '../actions/research.js'
import { HydratedSellCars, isSellCars } from '../actions/selling.js'
import {
    HydratedStartYear,
    isStartYear,
    HydratedPrintBrochures,
    isPrintBrochures,
    HydratedCloseMarket,
    isCloseMarket,
    HydratedAdvanceExpectations,
    isAdvanceExpectations
} from '../actions/years.js'
import { HydratedHorselessGameState, type HorselessProjectedState } from '../model/gameState.js'

export class HorselessHydrator implements GameHydrator<
    HorselessProjectedState,
    HydratedHorselessGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isSubmitBuild(data):
                return new HydratedSubmitBuild(data)
            case isWithdrawBuild(data):
                return new HydratedWithdrawBuild(data)
            case isFinishBuild(data):
                return new HydratedFinishBuild(data)
            case isReturnBuild(data):
                return new HydratedReturnBuild(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isGrowDemand(data):
                return new HydratedGrowDemand(data)
            case isOpenMarket(data):
                return new HydratedOpenMarket(data)
            case isSetFocus(data):
                return new HydratedSetFocus(data)
            case isPassFocus(data):
                return new HydratedPassFocus(data)
            case isSettleFocus(data):
                return new HydratedSettleFocus(data)
            case isAdvanceResearch(data):
                return new HydratedAdvanceResearch(data)
            case isSellCars(data):
                return new HydratedSellCars(data)
            case isStartYear(data):
                return new HydratedStartYear(data)
            case isPrintBrochures(data):
                return new HydratedPrintBrochures(data)
            case isCloseMarket(data):
                return new HydratedCloseMarket(data)
            case isAdvanceExpectations(data):
                return new HydratedAdvanceExpectations(data)
            default:
                throw Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: HorselessProjectedState): HydratedHorselessGameState {
        return new HydratedHorselessGameState(state)
    }
}
