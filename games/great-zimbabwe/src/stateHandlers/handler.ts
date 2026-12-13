import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'

export type ZimbabweContext = MachineContext<HydratedZimbabweGameState>

export abstract class ZimbabweStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedZimbabweGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, _context: ZimbabweContext): boolean {
        return this.accepts.some((type) => type === action.type)
    }

    validActionsForPlayer(playerId: string, context: ZimbabweContext): ActionType[] {
        return this.available(playerId, context.gameState)
            .filter(([, allowed]) => allowed)
            .map(([type]) => type)
    }

    protected available(
        _playerId: string,
        _state: HydratedZimbabweGameState
    ): [ActionType, boolean][] {
        return []
    }

    abstract enter(context: ZimbabweContext): void

    abstract onAction(action: HydratedAction, context: ZimbabweContext): MachineState
}
