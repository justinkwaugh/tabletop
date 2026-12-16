import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'

export type FoodChainContext = MachineContext<HydratedFoodChainGameState>

export abstract class FoodChainStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedFoodChainGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, _context: FoodChainContext): boolean {
        return this.accepts.some((type) => type === action.type)
    }

    validActionsForPlayer(playerId: string, context: FoodChainContext): ActionType[] {
        return this.available(playerId, context.gameState)
            .filter(([, allowed]) => allowed)
            .map(([type]) => type)
    }

    protected available(
        _playerId: string,
        _state: HydratedFoodChainGameState
    ): [ActionType, boolean][] {
        return []
    }

    abstract enter(context: FoodChainContext): void

    abstract onAction(action: HydratedAction, context: FoodChainContext): MachineState
}
