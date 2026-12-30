import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedDiscard, isDiscard } from '../actions/discard.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarkCityGameState } from '../model/gameState.js'
import { afterOption, turnHolder } from './flow.js'

type DiscardingAction = HydratedDiscard

// Down to six cards before the turn ends.
export class DiscardingStateHandler implements MachineStateHandler<
    DiscardingAction,
    HydratedZarkCityGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): action is DiscardingAction {
        return isDiscard(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        const { gameState: state } = context
        if (turnHolder(state) !== playerId) return []
        return [ActionType.Discard]
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        _action: DiscardingAction,
        context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        return afterOption(context.gameState)
    }
}
