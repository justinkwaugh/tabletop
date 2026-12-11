import type { HydratedAction } from '@tabletop/common'
import {
    CollectHarvests,
    FlowWater,
    RaisePrices,
    harvestDeciderId,
    isFlowWater,
    isRaisePrices
} from '../actions/rain.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import { FlowStop, deciderOf, pendingFrame } from '../model/water.js'
import { UrStateHandler, type UrContext } from './handler.js'

export class FlowingWaterStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.FlowWater]

    enter(context: UrContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(FlowWater, {})
    }

    onAction(action: HydratedAction, _context: UrContext): MachineState {
        const stop = isFlowWater(action) ? action.metadata?.stop : undefined
        return stop === FlowStop.Decision
            ? MachineState.DistributingWater
            : MachineState.CollectingHarvests
    }
}

function waterDeciderId(state: HydratedUrGameState): string {
    return deciderOf(state, pendingFrame(state).frame)
}

export class DistributingWaterStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.DistributeWater]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.DistributeWater, waterDeciderId(state) === playerId]
        ]
        return result
    }

    enter(context: UrContext) {
        context.gameState.activePlayerIds = [waterDeciderId(context.gameState)]
    }

    onAction(_action: HydratedAction, _context: UrContext): MachineState {
        return MachineState.FlowingWater
    }
}

export class CollectingHarvestsStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.CollectHarvests]

    enter(context: UrContext) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(CollectHarvests, {})
    }

    onAction(_action: HydratedAction, _context: UrContext): MachineState {
        return MachineState.ChoosingHarvestUse
    }
}

export class ChoosingHarvestUseStateHandler extends UrStateHandler {
    protected readonly accepts = [ActionType.UseHarvest, ActionType.RaisePrices]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const result: [ActionType, boolean][] = [
            [
                ActionType.UseHarvest,
                state.harvests !== undefined && harvestDeciderId(state) === playerId
            ]
        ]
        return result
    }

    // Storing or distributing the harvests, then the land prices rise.
    enter(context: UrContext) {
        const state = context.gameState
        const deciderId = harvestDeciderId(state)
        if (deciderId === undefined) {
            state.activePlayerIds = []
            context.addSystemAction(RaisePrices, {})
            return
        }
        state.activePlayerIds = [deciderId]
    }

    onAction(action: HydratedAction, context: UrContext): MachineState {
        if (!isRaisePrices(action)) return MachineState.ChoosingHarvestUse
        return context.gameState.result !== undefined
            ? MachineState.EndOfGame
            : MachineState.Settlement
    }
}

export class EndOfGameStateHandler extends UrStateHandler {
    protected readonly accepts: ActionType[] = []

    enter(context: UrContext) {
        context.gameState.activePlayerIds = []
    }

    onAction(_action: HydratedAction, _context: UrContext): MachineState {
        throw Error('The game is over')
    }
}
