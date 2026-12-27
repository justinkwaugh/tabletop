import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedShootArrow, isShootArrow } from '../actions/shootArrow.js'
import { HydratedAmazonsGameState } from '../model/gameState.js'
import { finishTurn, turnHolder } from './turnFlow.js'

export class ShootingArrowStateHandler implements MachineStateHandler<
    HydratedShootArrow,
    HydratedAmazonsGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedAmazonsGameState>
    ): action is HydratedShootArrow {
        return isShootArrow(action)
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedAmazonsGameState>
    ): ActionType[] {
        return [ActionType.ShootArrow]
    }

    enter(context: MachineContext<HydratedAmazonsGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: HydratedShootArrow,
        context: MachineContext<HydratedAmazonsGameState>
    ): MachineState {
        const { next, ending } = finishTurn(context.gameState, action.playerId, context.gameConfig)
        assertExists(action.metadata, 'A shot arrow records where it landed')
        if (ending !== undefined) action.metadata.ending = ending
        return next
    }
}
