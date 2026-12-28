import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import type { HydratedRoadsAndBoatsPlayerState } from '../model/playerState.js'

export type RoadsAndBoatsContext = MachineContext<HydratedRoadsAndBoatsGameState>

export abstract class RoadsAndBoatsStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedRoadsAndBoatsGameState
> {
    protected abstract readonly accepts: readonly ActionType[]

    isValidAction(action: HydratedAction, { gameState }: RoadsAndBoatsContext): boolean {
        const type = this.accepts.find((accepted) => accepted === action.type)
        if (type === undefined) return false
        if (action.source === ActionSource.System) return true
        const { playerId, simultaneousGroupId: group } = action
        return (
            playerId !== undefined &&
            gameState.activePlayerIds.includes(playerId) &&
            (!gameState.oneAtATime ||
                this.available(gameState.getPlayerState(playerId), gameState).includes(type)) &&
            (group === undefined || group === simultaneousGroupId(gameState, type))
        )
    }

    validActionsForPlayer(playerId: string, { gameState }: RoadsAndBoatsContext): ActionType[] {
        return gameState.activePlayerIds.includes(playerId)
            ? this.available(gameState.getPlayerState(playerId), gameState)
            : []
    }

    protected available(
        _player: HydratedRoadsAndBoatsPlayerState,
        _state: HydratedRoadsAndBoatsGameState
    ): ActionType[] {
        return [...this.accepts]
    }

    enter(_context: RoadsAndBoatsContext) {}

    abstract onAction(action: HydratedAction, context: RoadsAndBoatsContext): MachineState
}
