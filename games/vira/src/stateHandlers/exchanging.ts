import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedExchange, isExchange } from '../actions/exchange.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'

// The declarer's first exchange in begär, the spel and köpmisär, and each exchange after turning
// cards in turné, vingel and tringel.
export class ExchangingStateHandler implements MachineStateHandler<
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
        return context.gameState.isDeclarer(playerId) ? [ActionType.Exchange] : []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        state.beginTurn(state.currentDeclarerId())
    }

    onAction(
        _action: HydratedExchange,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        context.gameState.finishTurn()
        return MachineState.Deciding
    }
}
