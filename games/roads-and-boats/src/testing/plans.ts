import {
    ActionSource,
    assert,
    assertExists,
    foreseePlan,
    type GameAction,
    type PlanContext
} from '@tabletop/common'
import { goodsOf } from '../components/goods.js'
import { ActionType } from '../definition/actions.js'
import type {
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { simultaneousGroupId } from '../model/groups.js'
import type { PlaceId } from '../model/land.js'
import type { Phase } from '../model/phases.js'
import type { Counts } from './position.js'
import { engine, type Move, type Table } from './table.js'

export const plan: Move = { type: ActionType.PlanAhead }
export const endPlan: Move = { type: ActionType.EndPlan }
export const end = (phase: Phase): Move => ({ type: ActionType.EndPhase, phase })
export const goes = (transporterId: string, ...path: PlaceId[]): Move => ({
    type: ActionType.Move,
    transporterId,
    geese: 0,
    path: path.map((place) => ({ place }))
})
export const loads = (transporterId: string, from: PlaceId, goods: Counts): Move => ({
    type: ActionType.MoveGoods,
    transporterId,
    from,
    to: transporterId,
    goods: goodsOf(goods)
})

let steps = 0
export function planned({ state }: Pick<Table, 'state'>, playerId: string, move: Move): GameAction {
    const group = simultaneousGroupId(state)
    steps += 1
    return {
        id: `p${steps}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        ...(group ? { simultaneousGroupId: group } : {}),
        ...move
    }
}

export const contextOf = (
    { game, state }: Table,
    playerId: string
): PlanContext<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState> => ({
    engine,
    game,
    state,
    playerId
})

export function foreseen(table: Table, playerId: string, plan: readonly GameAction[] = []) {
    const foresight = foreseePlan(contextOf(table, playerId), plan)
    assertExists(foresight, 'The player can plan')
    assert(foresight.broken === undefined, 'The plan works to its end')
    return foresight.outcomes.at(-1)?.state ?? foresight.start
}
