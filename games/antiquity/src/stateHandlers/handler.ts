import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { isOrderHarvest } from '../actions/orderHarvest.js'
import { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { harvestOrderProblem, mayOrderHarvest } from '../model/harvest.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'

export type AntiquityContext = MachineContext<HydratedAntiquityGameState>

export abstract class AntiquityStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedAntiquityGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, { gameState }: AntiquityContext): boolean {
        if (isOrderHarvest(action)) {
            const producer = gameState.countryside.producers.find(
                ({ id }) => id === action.producerId
            )
            return (
                producer !== undefined &&
                harvestOrderProblem(producer, action.playerId, action.order) === undefined
            )
        }
        if (!this.accepts.some((type) => type === action.type)) return false
        return (
            action.source === ActionSource.System ||
            (action.playerId !== undefined && gameState.activePlayerIds.includes(action.playerId))
        )
    }

    validActionsForPlayer(playerId: string, { gameState }: AntiquityContext): ActionType[] {
        const own = gameState.activePlayerIds.includes(playerId)
            ? this.available(gameState.getPlayerState(playerId), gameState)
                  .filter(([, allowed]) => allowed)
                  .map(([type]) => type)
            : []
        const canOrder = gameState.countryside.producersOf(playerId).some(mayOrderHarvest)
        return canOrder ? [...own, ActionType.OrderHarvest] : own
    }

    protected available(
        _player: HydratedAntiquityPlayerState,
        _state: HydratedAntiquityGameState
    ): [ActionType, boolean][] {
        return []
    }

    enter(_context: AntiquityContext) {}

    onAction(action: HydratedAction, context: AntiquityContext): MachineState {
        return isOrderHarvest(action)
            ? context.gameState.machineState
            : this.afterAction(action, context)
    }

    protected abstract afterAction(action: HydratedAction, context: AntiquityContext): MachineState
}
