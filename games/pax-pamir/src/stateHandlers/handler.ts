import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from '../model/gameState.js'

export type PaxContext = MachineContext<HydratedPaxGameState>

export abstract class PaxStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedPaxGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, _context: PaxContext): boolean {
        return this.accepts.some((type) => type === action.type)
    }

    validActionsForPlayer(playerId: string, context: PaxContext): ActionType[] {
        return this.available(playerId, context.gameState)
    }

    protected available(playerId: string, state: HydratedPaxGameState): ActionType[] {
        return state.activePlayerIds.includes(playerId) ? [...this.accepts] : []
    }

    abstract enter(context: PaxContext): void

    abstract onAction(action: HydratedAction, context: PaxContext): MachineState
}
