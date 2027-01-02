import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedDrawLine, isDrawLine } from '../actions/drawLine.js'
import { HydratedRemoveHouse, isRemoveHouse } from '../actions/removeHouse.js'
import { HydratedStreetcarGameState } from '../model/gameState.js'

type DevelopingAction = HydratedDrawLine | HydratedRemoveHouse

export function turnHolder(state: HydratedStreetcarGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'Lines are drawn and houses removed only during a turn')
    return turn.playerId
}

// A turn is up to three actions in any order: one or two lines, and one house after the first
// turn. It ends once both are done; the game ends after a turn that leaves no house to remove.
export class DevelopingStateHandler implements MachineStateHandler<
    DevelopingAction,
    HydratedStreetcarGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedStreetcarGameState>
    ): action is DevelopingAction {
        return isDrawLine(action) || isRemoveHouse(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedStreetcarGameState>
    ): ActionType[] {
        const state = context.gameState
        if (playerId !== turnHolder(state)) return []
        return [
            ...(state.linesDone(playerId) ? [] : [ActionType.DrawLine]),
            ...(state.mayRemove() ? [ActionType.RemoveHouse] : [])
        ]
    }

    enter(context: MachineContext<HydratedStreetcarGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: DevelopingAction,
        context: MachineContext<HydratedStreetcarGameState>
    ): MachineState {
        const state = context.gameState
        if (!state.turnComplete(action.playerId)) return MachineState.Developing
        state.turnManager.endTurn(state.actionCount)
        state.clearTurn()
        if (state.noHousingLimitsLeft()) return MachineState.EndOfGame
        state.turnManager.startNextTurn(state.actionCount)
        return MachineState.Developing
    }
}
