import type { HydratedAction } from '@tabletop/common'
import { SkipPizzaRadio, pizzaRadioSites } from '../actions/bonus.js'
import { PassCoffeeShop, coffeeShopBuilder } from '../actions/coffee.js'
import { CleanUp, RunCampaigns, ServeDinner, isCleanUp, isRunCampaigns } from '../actions/rounds.js'
import {
    ChooseOrder,
    OpenStructures,
    isOpenStructures,
    openPositions
} from '../actions/structure.js'
import { ActionType } from '../definition/actions.js'
import { rulesOf } from '../definition/gameConfig.js'
import { MachineState } from '../definition/states.js'
import {
    beginCleanUp,
    beginOrderOfBusiness,
    beginPayday,
    beginRound,
    beginWorking
} from '../model/flow.js'
import { Board } from '../model/board.js'
import { mayPlaceCoffeeShop } from '../model/coffeeShops.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import { FoodChainStateHandler, type FoodChainContext } from './handler.js'

function activeMay(type: ActionType) {
    return (playerId: string, state: HydratedFoodChainGameState): [ActionType, boolean][] => [
        [type, state.activePlayerIds.includes(playerId)]
    ]
}

export class RestructuringStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.SubmitStructure, ActionType.OpenStructures]
    protected override available = activeMay(ActionType.SubmitStructure)

    enter(context: FoodChainContext) {
        if (context.gameState.activePlayerIds.length === 0) {
            context.addSystemAction(OpenStructures, { revealsInfo: true })
        }
    }

    onAction(action: HydratedAction, context: FoodChainContext): MachineState {
        if (!isOpenStructures(action)) return MachineState.Restructuring
        beginOrderOfBusiness(context.gameState)
        return MachineState.OrderOfBusiness
    }
}

export class OrderOfBusinessStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.ChooseOrder]
    protected override available = activeMay(ActionType.ChooseOrder)

    enter(context: FoodChainContext) {
        const state = context.gameState
        const playerId = state.turnPlayerId()
        if (playerId === undefined) return
        state.activePlayerIds = [playerId]
        const positions = openPositions(state)
        if (positions.length === 1) {
            context.addSystemAction(ChooseOrder, { playerId, position: positions[0] })
        }
    }

    onAction(_action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        if (state.turnPlayerId() !== undefined) return MachineState.OrderOfBusiness
        beginWorking(state)
        return MachineState.Working
    }
}

export class DinnertimeStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.ServeDinner]

    enter(context: FoodChainContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(ServeDinner, {})
    }

    onAction(_action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        if (state.result) return MachineState.EndOfGame
        if (state.pizzaRadios.length > 0) return MachineState.PizzaRadios
        beginPayday(state, rulesOf(context.gameConfig))
        return MachineState.Payday
    }
}

// The sellers of the first pizzas place a radio by each house that bought one, in the order
// the houses ate.
export class PizzaRadiosStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.PlacePizzaRadio, ActionType.SkipPizzaRadio]

    protected override available(
        playerId: string,
        state: HydratedFoodChainGameState
    ): [ActionType, boolean][] {
        return [[ActionType.PlacePizzaRadio, state.pizzaRadios[0]?.playerId === playerId]]
    }

    enter(context: FoodChainContext) {
        const state = context.gameState
        const [radio] = state.pizzaRadios
        if (!radio) return
        state.activePlayerIds = [radio.playerId]
        if (pizzaRadioSites(state, new Board(state), radio.house).length === 0) {
            context.addSystemAction(SkipPizzaRadio, { playerId: radio.playerId })
        }
    }

    onAction(_action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        if (state.pizzaRadios.length > 0) return MachineState.PizzaRadios
        beginPayday(state, rulesOf(context.gameConfig))
        return MachineState.Payday
    }
}

export class PaydayStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.PaySalaries, ActionType.RunCampaigns]
    protected override available = activeMay(ActionType.PaySalaries)

    enter(context: FoodChainContext) {
        if (context.gameState.activePlayerIds.length === 0) {
            context.addSystemAction(RunCampaigns, {})
        }
    }

    onAction(action: HydratedAction, context: FoodChainContext): MachineState {
        if (!isRunCampaigns(action)) return MachineState.Payday
        beginCleanUp(context.gameState)
        return MachineState.CleanUp
    }
}

// Freezers are filled first, all at once; then the chains that sold the first coffee open their
// coffee shops one after another, in the order of business.
export class CleanUpStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [
        ActionType.StoreGoods,
        ActionType.PlaceCoffeeShop,
        ActionType.PassCoffeeShop,
        ActionType.CleanUp
    ]

    protected override available(
        playerId: string,
        state: HydratedFoodChainGameState
    ): [ActionType, boolean][] {
        const building = coffeeShopBuilder(state) === playerId
        return [
            [ActionType.StoreGoods, !building && state.activePlayerIds.includes(playerId)],
            [ActionType.PlaceCoffeeShop, building],
            [ActionType.PassCoffeeShop, building]
        ]
    }

    enter(context: FoodChainContext) {
        const state = context.gameState
        if (state.activePlayerIds.length > 0) return
        const [builder] = state.coffeeShopBuilders
        if (builder === undefined) {
            context.addSystemAction(CleanUp, {})
            return
        }
        state.activePlayerIds = [builder]
        if (!mayPlaceCoffeeShop(state, new Board(state), builder, false)) {
            context.addSystemAction(PassCoffeeShop, { playerId: builder })
        }
    }

    onAction(action: HydratedAction, context: FoodChainContext): MachineState {
        return isCleanUp(action) ? beginRound(context.gameState) : MachineState.CleanUp
    }
}

export class EndOfGameStateHandler extends FoodChainStateHandler {
    protected readonly accepts = []

    enter(context: FoodChainContext) {
        context.gameState.activePlayerIds = []
    }

    onAction(_action: HydratedAction, _context: FoodChainContext): MachineState {
        return MachineState.EndOfGame
    }
}
