import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedDiscard, isDiscard } from '../actions/discard.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { afterDiscard } from './transitions.js'

export class DiscardingStateHandler implements MachineStateHandler<
    HydratedDiscard,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedDiscard {
        return isDiscard(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedViraGameState>
    ): ActionType[] {
        return context.gameState.isDeclarer(playerId) ? [ActionType.Discard] : []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        state.beginTurn(state.currentDeclarerId())
    }

    onAction(
        _action: HydratedDiscard,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        const state = context.gameState
        state.finishTurn()
        return afterDiscard(state)
    }
}
