import {
    assert,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { Opening, openingFromConfig } from '../definition/config.js'
import { HydratedMoveAmazon, isMoveAmazon } from '../actions/moveAmazon.js'
import { HydratedSwapColors, isSwapColors } from '../actions/swapColors.js'
import { HydratedAmazonsGameState } from '../model/gameState.js'
import { finishTurn, turnHolder } from './turnFlow.js'

type MovingAction = HydratedMoveAmazon | HydratedSwapColors

export class MovingAmazonStateHandler implements MachineStateHandler<
    MovingAction,
    HydratedAmazonsGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedAmazonsGameState>
    ): action is MovingAction {
        return isMoveAmazon(action) || (isSwapColors(action) && this.swapAllowed(context))
    }

    validActionsForPlayer(
        _playerId: string,
        context: MachineContext<HydratedAmazonsGameState>
    ): ActionType[] {
        return this.swapAllowed(context)
            ? [ActionType.MoveAmazon, ActionType.SwapColors]
            : [ActionType.MoveAmazon]
    }

    enter(context: MachineContext<HydratedAmazonsGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: MovingAction,
        context: MachineContext<HydratedAmazonsGameState>
    ): MachineState {
        const { gameState, gameConfig } = context
        if (isSwapColors(action)) {
            gameState.turnManager.endTurn(gameState.actionCount)
            gameState.turnManager.startNextTurn(gameState.actionCount)
            return MachineState.MovingAmazon
        }
        if (!this.shotless(action.playerId, context)) {
            return MachineState.ShootingArrow
        }
        gameState.skipShot()
        const { next, ending } = finishTurn(gameState, action.playerId, gameConfig)
        // Before any arrow, only amazons block amazons, too few to shut a side in or off.
        assert(ending === undefined, 'An opening move without a shot cannot end the game')
        return next
    }

    private shotless(playerId: string, context: MachineContext<HydratedAmazonsGameState>) {
        return (
            openingFromConfig(context.gameConfig) === Opening.NoFirstShot &&
            context.gameState.isShotless(playerId)
        )
    }

    private swapAllowed(context: MachineContext<HydratedAmazonsGameState>): boolean {
        return (
            openingFromConfig(context.gameConfig) === Opening.PieRule &&
            context.gameState.swapIsOpen()
        )
    }
}
