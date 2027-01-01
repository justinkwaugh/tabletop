import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'
import { MachineState } from '../definition/states.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedZarcanaGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedZarcanaGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedZarcanaGameState>) {
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        throw Error('No actions are valid once the game is over')
    }
}
