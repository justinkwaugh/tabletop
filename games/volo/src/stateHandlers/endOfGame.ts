import {
    type HydratedAction,
    type MachineStateHandler,
    GameResult,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedVoloGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedVoloGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedVoloGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedVoloGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedVoloGameState>) {
        context.gameState.result =
            context.gameState.winningPlayerIds.length > 1 ? GameResult.Draw : GameResult.Win
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedVoloGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
