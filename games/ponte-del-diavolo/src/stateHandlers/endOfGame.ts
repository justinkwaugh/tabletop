import {
    type HydratedAction,
    type MachineStateHandler,
    GameResult,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedPonteGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedPonteGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedPonteGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedPonteGameState>
    ): ActionType[] {
        return []
    }

    // Most points wins, then most islands, then most bridges; past that it is a draw.
    enter(context: MachineContext<HydratedPonteGameState>) {
        const { gameState } = context
        const leaders = gameState.leaders()
        gameState.result = leaders.length === 1 ? GameResult.Win : GameResult.Draw
        gameState.winningPlayerIds = leaders
        gameState.activePlayerIds = []
        gameState.lightPassed = false
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedPonteGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
