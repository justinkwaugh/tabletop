import {
    MachineContext,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedWabashGameState } from '../model/gameState.js'

export class ChoosingDecisionStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedWabashGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedWabashGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedWabashGameState>) {
        const state = context.gameState
        if (!state.turnManager.currentTurn()) {
            this.startTurn(state)
        }
        state.activePlayerIds = [state.turnPlayerId()]
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        throw Error('No Decision is built yet')
    }

    // Initial auctions: play starts with the PA buyer and goes clockwise.
    private startTurn(state: HydratedWabashGameState) {
        if (state.turnManager.series.length > 0) {
            state.turnManager.startNextTurn(state.actionCount)
            return
        }
        const [paBuyerId] = state.railroad(RailroadId.PA).owners
        assertExists(paBuyerId, 'The opening auctions sell the PA share first')
        state.turnManager.startTurn(paBuyerId, state.actionCount)
    }
}
