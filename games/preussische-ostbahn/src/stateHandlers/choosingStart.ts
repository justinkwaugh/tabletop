import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedChooseStart, isChooseStart } from '../actions/chooseStart.js'
import type { HydratedOstbahnGameState } from '../model/gameState.js'
import { openInitialAuction } from './flow.js'

export class ChoosingStartStateHandler implements MachineStateHandler<
    HydratedChooseStart,
    HydratedOstbahnGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedOstbahnGameState>
    ): action is HydratedChooseStart {
        return isChooseStart(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedOstbahnGameState>
    ): ActionType[] {
        return HydratedChooseStart.canChoose(context.gameState, playerId)
            ? [ActionType.ChooseStart]
            : []
    }

    enter(context: MachineContext<HydratedOstbahnGameState>) {
        const [buyerId] = startingRailroad(context.gameState).owners
        assertExists(buyerId, 'A railroad waiting for its start has a buyer')
        context.gameState.activePlayerIds = [buyerId]
    }

    onAction(
        action: HydratedChooseStart,
        context: MachineContext<HydratedOstbahnGameState>
    ): MachineState {
        return openInitialAuction(context.gameState, action.playerId)
    }
}

function startingRailroad(state: HydratedOstbahnGameState) {
    const railroad = state.awaitingStart()
    assertExists(railroad, 'Choosing a start needs a railroad waiting for one')
    return railroad
}
