import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedDrawMore, isDrawMore } from '../actions/drawMore.js'
import { HydratedGrow, isGrow } from '../actions/grow.js'
import { HydratedSpawn, isSpawn } from '../actions/spawn.js'
import { HydratedBuild, isBuild } from '../actions/build.js'
import { HydratedMove, isMove } from '../actions/move.js'
import { HydratedAttack, isAttack } from '../actions/attack.js'
import { HydratedFly, isFly } from '../actions/fly.js'
import { HydratedHatch, isHatch } from '../actions/hatch.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarkCityGameState } from '../model/gameState.js'
import { afterOption, turnHolder } from './flow.js'

type ChoosingOptionAction =
    | HydratedDrawMore
    | HydratedGrow
    | HydratedSpawn
    | HydratedBuild
    | HydratedMove
    | HydratedAttack
    | HydratedFly
    | HydratedHatch

// The turn's one option of the eight.
export class ChoosingOptionStateHandler implements MachineStateHandler<
    ChoosingOptionAction,
    HydratedZarkCityGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): action is ChoosingOptionAction {
        return (
            isDrawMore(action) ||
            isGrow(action) ||
            isSpawn(action) ||
            isBuild(action) ||
            isMove(action) ||
            isAttack(action) ||
            isFly(action) ||
            isHatch(action)
        )
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        const { gameState: state } = context
        if (turnHolder(state) !== playerId) return []
        const faction = state.turnFaction()
        if (!state.hasPyramids(faction.id)) return [ActionType.DrawMore, ActionType.Hatch]
        return [
            ActionType.DrawMore,
            ActionType.Grow,
            ActionType.Spawn,
            ActionType.Build,
            ActionType.Move,
            ActionType.Attack,
            ActionType.Fly
        ]
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        _action: ChoosingOptionAction,
        context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        return afterOption(context.gameState)
    }
}
