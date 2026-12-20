import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedPlaceTile, isPlaceTile } from '../actions/placeTile.js'
import { HydratedPonteGameState } from '../model/gameState.js'
import { finishTurn, turnHolder } from './turnFlow.js'

export class PlacingSecondTileStateHandler implements MachineStateHandler<
    HydratedPlaceTile,
    HydratedPonteGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPonteGameState>
    ): action is HydratedPlaceTile {
        return isPlaceTile(action)
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedPonteGameState>
    ): ActionType[] {
        return [ActionType.PlaceTile]
    }

    enter(context: MachineContext<HydratedPonteGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: HydratedPlaceTile,
        context: MachineContext<HydratedPonteGameState>
    ): MachineState {
        assertExists(action.metadata, 'A placed tile records what it did')
        const { next, passedPlayerIds } = finishTurn(context.gameState, action.playerId, false)
        if (passedPlayerIds.length > 0) {
            action.metadata = { ...action.metadata, passedPlayerIds }
        }
        return next
    }
}
