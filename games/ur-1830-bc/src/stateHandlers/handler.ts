import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedUrGameState } from '../model/gameState.js'

export type UrContext = MachineContext<HydratedUrGameState>

// The actions a state accepts, and which of them each player may take now.
export abstract class UrStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedUrGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, _context: UrContext): boolean {
        return this.accepts.some((type) => type === action.type)
    }

    validActionsForPlayer(playerId: string, context: UrContext): ActionType[] {
        return this.available(playerId, context.gameState)
            .filter(([, allowed]) => allowed)
            .map(([type]) => type)
    }

    protected available(_playerId: string, _state: HydratedUrGameState): [ActionType, boolean][] {
        return []
    }

    abstract enter(context: UrContext): void

    abstract onAction(action: HydratedAction, context: UrContext): MachineState
}
