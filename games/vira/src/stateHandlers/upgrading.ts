import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedUpgrade, isUpgrade } from '../actions/upgrade.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { afterContract } from './transitions.js'

// Straight after the auction the declarer of a solo or köpmisär keeps it or upgrades it.
export class UpgradingStateHandler implements MachineStateHandler<
    HydratedUpgrade,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedUpgrade {
        return isUpgrade(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedViraGameState>
    ): ActionType[] {
        return context.gameState.isDeclarer(playerId) ? [ActionType.Upgrade] : []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        state.beginTurn(state.currentDeclarerId())
    }

    onAction(
        _action: HydratedUpgrade,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        const state = context.gameState
        state.finishTurn()
        return afterContract(state)
    }
}
