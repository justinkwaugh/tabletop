import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { HydratedZarkCityGameState } from '../model/gameState.js'
import { MachineState } from '../definition/states.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedZarkCityGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        throw Error('No actions are valid once the game is over')
    }
}
