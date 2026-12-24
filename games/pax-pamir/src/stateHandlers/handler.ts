import { MachineContext, type HydratedAction, type MachineStateHandler } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { commandable } from '../model/interrupts.js'

export type PaxContext = MachineContext<HydratedPaxGameState>

export abstract class PaxStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedPaxGameState
> {
    protected abstract readonly accepts: readonly ActionType[]
    // Whether players may tell their capabilities what to do meanwhile, in or out of turn.
    protected readonly takesOrders: boolean = false

    isValidAction(action: HydratedAction, _context: PaxContext): boolean {
        if (action.type === ActionType.OrderCapability) return this.takesOrders
        return this.accepts.some((type) => type === action.type)
    }

    validActionsForPlayer(playerId: string, context: PaxContext): ActionType[] {
        const orders = this.takesOrders && commandable(context.gameState, playerId).length > 0
        return [
            ...this.available(playerId, context.gameState),
            ...(orders ? [ActionType.OrderCapability] : [])
        ]
    }

    protected available(playerId: string, state: HydratedPaxGameState): ActionType[] {
        return state.activePlayerIds.includes(playerId) ? [...this.accepts] : []
    }

    abstract enter(context: PaxContext): void

    abstract onAction(action: HydratedAction, context: PaxContext): MachineState
}
