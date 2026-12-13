import { assertExists, type HydratedAction } from '@tabletop/common'
import { HydratedBid, PassBid, giverId } from '../actions/generosity.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { canGive } from '../model/generosity.js'
import { startRound } from '../model/rounds.js'
import { ZimbabweStateHandler, type ZimbabweContext } from './handler.js'

export class GenerosityStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = [ActionType.Bid, ActionType.PassBid]

    protected override available(playerId: string, state: HydratedZimbabweGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.Bid, HydratedBid.canBid(state, playerId)],
            [ActionType.PassBid, giverId(state) === playerId]
        ]
        return result
    }

    // The owner of the first plaque in the queue gives first.
    enter(context: ZimbabweContext) {
        const state = context.gameState
        if (!state.generosity) {
            startRound(state)
            state.turnManager.restartTurnOrder(state.actionCount)
        }
        const playerId = giverId(state)
        assertExists(playerId, 'A player is giving')
        state.activePlayerIds = [playerId]
        if (!canGive(state, playerId)) context.addSystemAction(PassBid, { playerId })
    }

    onAction(_action: HydratedAction, context: ZimbabweContext): MachineState {
        return context.gameState.generosity
            ? MachineState.Generosity
            : MachineState.ReligionAndCulture
    }
}
