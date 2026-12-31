import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedDeclareMisar, isDeclareMisar } from '../actions/declareMisar.js'
import { HydratedNameTrump, isNameTrump, NameTrump } from '../actions/nameTrump.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { afterTrump } from './transitions.js'

type NamingTrumpAction = HydratedNameTrump | HydratedDeclareMisar

// The declarer names trumps, or in a gask 0 to 4 bid plain may play a misär instead (Pagat). After a
// bid in Preference there is only one suit to name, so the game names it, with no player, in the
// cascade of the action that led here; the declarer has no turn.
export class NamingTrumpStateHandler implements MachineStateHandler<
    NamingTrumpAction,
    HydratedViraGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedViraGameState>
    ): action is NamingTrumpAction {
        const state = context.gameState
        if (isDeclareMisar(action)) {
            return state.mayDeclareMisar() && state.isDeclarer(action.playerId)
        }
        if (!isNameTrump(action)) {
            return false
        }
        // The game names a sole trump; otherwise the declarer chooses.
        return state.soleTrump() === undefined
            ? action.source === ActionSource.User &&
                  action.playerId !== undefined &&
                  state.isDeclarer(action.playerId)
            : action.source === ActionSource.System && action.playerId === undefined
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedViraGameState>
    ): ActionType[] {
        const state = context.gameState
        if (!state.isDeclarer(playerId) || state.soleTrump() !== undefined) {
            return []
        }
        return state.mayDeclareMisar()
            ? [ActionType.NameTrump, ActionType.DeclareMisar]
            : [ActionType.NameTrump]
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        const suit = state.soleTrump()
        if (suit === undefined) {
            state.beginTurn(state.currentDeclarerId())
        } else {
            context.addSystemAction(NameTrump, { suit })
        }
    }

    onAction(
        action: NamingTrumpAction,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        const state = context.gameState
        if (action.source === ActionSource.User) {
            state.finishTurn()
        }
        return afterTrump(state)
    }
}
