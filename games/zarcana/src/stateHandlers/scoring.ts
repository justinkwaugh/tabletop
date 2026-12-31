import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedScoreGame, isScoreGame } from '../actions/scoreGame.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'

export class ScoringStateHandler implements MachineStateHandler<
    HydratedScoreGame,
    HydratedZarcanaGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): action is HydratedScoreGame {
        return isScoreGame(action)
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
        _action: HydratedScoreGame,
        _context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        return MachineState.EndOfGame
    }
}
