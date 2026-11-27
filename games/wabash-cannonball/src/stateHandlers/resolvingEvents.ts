import {
    MachineContext,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import { nextTurnEvent } from '../model/events.js'
import type { HydratedWabashGameState } from '../model/gameState.js'

// The events of a turn resolve here, one system action each, in the order nextTurnEvent
// gives; until those actions exist the game waits here with nobody to act.
export class ResolvingEventsStateHandler implements MachineStateHandler<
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
        assertExists(nextTurnEvent(state), 'Events resolve only when one is due')
        state.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        throw Error('No event action is built yet')
    }
}
