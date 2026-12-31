import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedExchange, isExchange } from '../actions/exchange.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { toOpponentsExchange } from './transitions.js'

export class OpponentsExchangingStateHandler implements MachineStateHandler<
    HydratedExchange,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedExchange {
        return isExchange(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedViraGameState>
    ): ActionType[] {
        return playerId === context.gameState.nextExchangerId() ? [ActionType.Exchange] : []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        const exchangerId = state.nextExchangerId()
        assertExists(exchangerId, 'An opponent is due to exchange')
        state.beginTurn(exchangerId)
    }

    onAction(
        _action: HydratedExchange,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        const state = context.gameState
        state.finishTurn()
        return toOpponentsExchange(state)
    }
}
