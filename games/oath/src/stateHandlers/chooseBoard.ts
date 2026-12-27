import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { HydratedOathGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { HydratedChooseBoard, isChooseBoard } from '../actions/chooseBoard.js'
import { nextBoardChooserId } from '../util/boardChoice.js'

// R-1.9 — a continued game's boards, chosen one player at a time in turn order, before the rest
// of setup (R-1.19 to R-1.23) waits on anyone.
export class ChooseBoardStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedOathGameState
> {
    isValidAction(action: HydratedAction, context: MachineContext<HydratedOathGameState>): boolean {
        if (!action.playerId || action.type !== ActionType.ChooseBoard) return false
        return HydratedChooseBoard.canDoChooseBoard(context.gameState, action.playerId)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedOathGameState>
    ): string[] {
        return HydratedChooseBoard.canDoChooseBoard(context.gameState, playerId)
            ? [ActionType.ChooseBoard]
            : []
    }

    enter(context: MachineContext<HydratedOathGameState>) {
        // No turn is opened: R-4 has not started one.
        const waitingOn = nextBoardChooserId(context.gameState)
        context.gameState.activePlayerIds = waitingOn ? [waitingOn] : []
    }

    onAction(action: HydratedAction, context: MachineContext<HydratedOathGameState>): MachineState {
        if (isChooseBoard(action)) {
            return context.gameState.boardChoice ? MachineState.ChooseBoard : MachineState.Setup
        }
        throw Error(`Unhandled action type: ${action.type}`)
    }
}
