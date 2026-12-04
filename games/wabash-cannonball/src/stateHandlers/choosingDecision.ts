import {
    MachineContext,
    assert,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedCapitalize, isCapitalize } from '../actions/capitalize.js'
import { HydratedDevelop, isDevelop } from '../actions/develop.js'
import { HydratedExpand, isExpand } from '../actions/expand.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { holdsShare } from '../model/network.js'
import { afterDecision } from './flow.js'

type DecisionAction = HydratedCapitalize | HydratedDevelop | HydratedExpand

export class ChoosingDecisionStateHandler implements MachineStateHandler<
    DecisionAction,
    HydratedWabashGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): action is DecisionAction {
        return isCapitalize(action) || isDevelop(action) || isExpand(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedWabashGameState>
    ): ActionType[] {
        const state = context.gameState
        const available: [ActionType, boolean][] = [
            [ActionType.Capitalize, HydratedCapitalize.canCapitalize(state, playerId)],
            [ActionType.Develop, HydratedDevelop.canDevelop(state, playerId)],
            [ActionType.Expand, HydratedExpand.canExpand(state, playerId)]
        ]
        return available.filter(([, allowed]) => allowed).map(([type]) => type)
    }

    enter(context: MachineContext<HydratedWabashGameState>) {
        const state = context.gameState
        if (!state.turnManager.currentTurn()) {
            this.startTurn(state)
        }
        state.activePlayerIds = [state.turnPlayerId()]
    }

    onAction(
        action: DecisionAction,
        context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        const state = context.gameState
        switch (true) {
            case isCapitalize(action):
                return action.railroadId === undefined
                    ? afterDecision(state)
                    : MachineState.ShareBidding
            case isDevelop(action):
                return afterDecision(state)
            case isExpand(action):
                return action.railroadId === undefined
                    ? afterDecision(state)
                    : MachineState.Expanding
            default:
                throw Error('Invalid action type')
        }
    }

    // Initial auctions: play starts with the PA buyer and goes clockwise.
    private startTurn(state: HydratedWabashGameState) {
        if (state.turnManager.series.length > 0) {
            state.turnManager.startNextTurn(state.actionCount)
            return
        }
        // The PA's one share is the opening auctions' first sale; its holder starts.
        const pa = state.railroad(RailroadId.PA)
        const [paBuyerId, ...others] = state.seatOrder.filter((playerId) =>
            holdsShare(pa, playerId)
        )
        assertExists(paBuyerId, 'The opening auctions sell the PA share first')
        assert(others.length === 0, 'Only the PA buyer holds a PA share after the openings')
        state.turnManager.startTurn(paBuyerId, state.actionCount)
        state.cycles.startRound(state.actionCount)
    }
}
