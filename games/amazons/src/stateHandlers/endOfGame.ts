import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedAmazonsGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedAmazonsGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedAmazonsGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedAmazonsGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedAmazonsGameState>) {
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedAmazonsGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
