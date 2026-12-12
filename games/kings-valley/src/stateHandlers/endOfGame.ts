import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedKingsValleyGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedKingsValleyGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedKingsValleyGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedKingsValleyGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedKingsValleyGameState>) {
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedKingsValleyGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
