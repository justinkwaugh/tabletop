import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedReserve, isReserve } from '../actions/reserve.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

// House rule: everyone yet to answer is asked at once.
export class ReservingStateHandler implements MachineStateHandler<
    HydratedReserve,
    HydratedDoppelkopfGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): action is HydratedReserve {
        return (
            isReserve(action) && context.gameState.mayReserve(action.playerId, action.reservation)
        )
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): ActionType[] {
        return context.gameState.unspokenPlayerIds().includes(playerId) ? [ActionType.Reserve] : []
    }

    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        const state = context.gameState
        state.activePlayerIds = state.unspokenPlayerIds()
    }

    onAction(
        _action: HydratedReserve,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): MachineState {
        return context.gameState.unspokenPlayerIds().length > 0
            ? MachineState.Reserving
            : MachineState.ResolvingReservations
    }
}
