import {
    type HydratedAction,
    type MachineStateHandler,
    GameResult,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedTakGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedTakGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedTakGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedTakGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedTakGameState>) {
        context.gameState.result =
            context.gameState.winningPlayerIds.length > 1 ? GameResult.Draw : GameResult.Win
        context.gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedTakGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
