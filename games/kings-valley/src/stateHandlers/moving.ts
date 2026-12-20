import {
    assertExists,
    GameResult,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedMovePiece, isMovePiece } from '../actions/movePiece.js'
import { HydratedPushPillar, isPushPillar } from '../actions/pushPillar.js'
import { HydratedKingsValleyGameState } from '../model/gameState.js'

type MovingAction = HydratedMovePiece | HydratedPushPillar

export class MovingStateHandler implements MachineStateHandler<
    MovingAction,
    HydratedKingsValleyGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedKingsValleyGameState>
    ): action is MovingAction {
        return isMovePiece(action) || isPushPillar(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedKingsValleyGameState>
    ): ActionType[] {
        return context.gameState.pushesFor(playerId).size > 0
            ? [ActionType.MovePiece, ActionType.PushPillar]
            : [ActionType.MovePiece]
    }

    enter(context: MachineContext<HydratedKingsValleyGameState>) {
        context.gameState.activePlayerIds = [MovingStateHandler.turnHolder(context.gameState)]
    }

    onAction(
        action: MovingAction,
        context: MachineContext<HydratedKingsValleyGameState>
    ): MachineState {
        const state = context.gameState
        state.turnManager.endTurn(state.actionCount)
        const ending = state.endingAfterMove(action.playerId)
        if (ending !== undefined) {
            assertExists(action.metadata, 'A move or push records where it came from')
            action.metadata.ending = ending
            state.winningPlayerIds = [ending.winnerId]
            state.result = GameResult.Win
            return MachineState.EndOfGame
        }
        state.turnManager.startNextTurn(state.actionCount)
        return MachineState.Moving
    }

    private static turnHolder(state: HydratedKingsValleyGameState): string {
        const turn = state.turnManager.currentTurn()
        assertExists(turn, 'A piece moves only during a turn')
        return turn.playerId
    }
}
