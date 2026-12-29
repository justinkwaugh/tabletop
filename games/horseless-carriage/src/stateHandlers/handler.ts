import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedHorselessGameState } from '../model/gameState.js'

export type HorselessContext = MachineContext<HydratedHorselessGameState>

export abstract class HorselessStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedHorselessGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, { gameState }: HorselessContext): boolean {
        if (!this.accepts.some((type) => type === action.type)) return false
        return (
            action.source === ActionSource.System ||
            (action.playerId !== undefined &&
                this.available(action.playerId, gameState).some((type) => type === action.type))
        )
    }

    validActionsForPlayer(playerId: string, { gameState }: HorselessContext): ActionType[] {
        return [...this.available(playerId, gameState)]
    }

    protected available(
        _playerId: string,
        _state: HydratedHorselessGameState
    ): readonly ActionType[] {
        return []
    }

    enter(_context: HorselessContext) {}

    abstract onAction(action: HydratedAction, context: HorselessContext): MachineState
}
