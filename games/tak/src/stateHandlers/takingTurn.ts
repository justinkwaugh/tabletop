import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedPlacePiece, isPlacePiece } from '../actions/placePiece.js'
import { HydratedMoveStack, isMoveStack } from '../actions/moveStack.js'
import { HydratedTakGameState } from '../model/gameState.js'
import { komiFromConfig } from '../definition/config.js'
import { turnHolder } from './turnFlow.js'

type TurnAction = HydratedPlacePiece | HydratedMoveStack

// Rules, On Each Turn: place a piece on an empty space or move a stack you control. A player always
// has a placement: the board is not full and their reserve not empty while the game goes on.
export class TakingTurnStateHandler implements MachineStateHandler<
    TurnAction,
    HydratedTakGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedTakGameState>
    ): action is TurnAction {
        return isPlacePiece(action) || isMoveStack(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedTakGameState>
    ): ActionType[] {
        return context.gameState.movableStacks(playerId).length > 0
            ? [ActionType.PlacePiece, ActionType.MoveStack]
            : [ActionType.PlacePiece]
    }

    enter(context: MachineContext<HydratedTakGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(action: TurnAction, context: MachineContext<HydratedTakGameState>): MachineState {
        const { gameState } = context
        gameState.turnManager.endTurn(gameState.actionCount)
        if (gameState.settleAfter(action.playerId, komiFromConfig(context.gameConfig))) {
            return MachineState.EndOfGame
        }
        gameState.turnManager.startNextTurn(gameState.actionCount)
        return MachineState.TakingTurn
    }
}
