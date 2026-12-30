import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { DrawTiles, type HydratedDrawTiles, isDrawTiles } from '../actions/drawTiles.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'

export class DrawingTilesStateHandler implements MachineStateHandler<
    HydratedDrawTiles,
    HydratedCannesGameState
> {
    isValidAction(action: HydratedAction): action is HydratedDrawTiles {
        return isDrawTiles(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedCannesGameState>) {
        context.gameState.activePlayerIds = [context.gameState.turnHolder().playerId]
        context.addSystemAction(DrawTiles)
    }

    onAction(): MachineState {
        return MachineState.LayingTiles
    }
}
