import type { HydratedAction } from '@tabletop/common'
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

export class CleanUpStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.StoreGoods, ActionType.CleanUp]
    protected override available = activeMay(ActionType.StoreGoods)

    enter(context: FoodChainContext) {
        if (context.gameState.activePlayerIds.length === 0) {
            context.addSystemAction(CleanUp, {})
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
