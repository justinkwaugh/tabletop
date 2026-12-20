import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { pieRuleFromConfig } from '../definition/config.js'
import { HydratedPlaceTile, isPlaceTile } from '../actions/placeTile.js'
import { HydratedBuildBridge, isBuildBridge } from '../actions/buildBridge.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { HydratedSwapColors, isSwapColors } from '../actions/swapColors.js'
import { HydratedPonteGameState } from '../model/gameState.js'
import { finishTurn, turnHolder } from './turnFlow.js'

type BuildingAction = HydratedPlaceTile | HydratedBuildBridge | HydratedPass | HydratedSwapColors

export class BuildingStateHandler implements MachineStateHandler<
    BuildingAction,
    HydratedPonteGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedPonteGameState>
    ): action is BuildingAction {
        return (
            isPlaceTile(action) ||
            isBuildBridge(action) ||
            isPass(action) ||
            (isSwapColors(action) && this.swapAllowed(context))
        )
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPonteGameState>
    ): ActionType[] {
        const { gameState } = context
        const color = gameState.colorOf(playerId)
        const twoFit = gameState.canPlaceTwo(playerId)
        return [
            ...(twoFit ? [ActionType.PlaceTile] : [ActionType.Pass]),
            ...(gameState.board.layout.canBuildBridge(color) ? [ActionType.BuildBridge] : []),
            ...(this.swapAllowed(context) ? [ActionType.SwapColors] : [])
        ]
    }

    enter(context: MachineContext<HydratedPonteGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: BuildingAction,
        context: MachineContext<HydratedPonteGameState>
    ): MachineState {
        if (isPlaceTile(action)) {
            return MachineState.PlacingSecondTile
        }
        const { next, passedPlayerIds } = finishTurn(
            context.gameState,
            action.playerId,
            isPass(action)
        )
        if (passedPlayerIds.length > 0) {
            action.metadata = { ...action.metadata, passedPlayerIds }
        }
        return next
    }

    private swapAllowed(context: MachineContext<HydratedPonteGameState>): boolean {
        return pieRuleFromConfig(context.gameConfig) && context.gameState.swapIsOpen()
    }
}
