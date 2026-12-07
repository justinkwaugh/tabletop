import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedWabashGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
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
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        throw Error('The game is over')
    }
}
