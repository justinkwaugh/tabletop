import { ActionSource, GameEngine, type GameAction } from '@tabletop/common'
import {
    ActionType,
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsRuntime,
    simultaneousGroupId,
    type Good,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'
import { scenarioFile } from './scenarios.js'

export type Step = { type: ActionType; playerId: string } & Record<string, unknown>

export function playedTogether(state: RoadsAndBoatsProjectedState) {
    delete state.oneAtATime
    state.activePlayerIds = [...state.turnManager.turnOrder]
}

/** The position with all in the movement phase at once, after these Actions: `step 0`, `step 1`, … */
export function movedTogether(steps: readonly Step[], scenario = 'movement') {
    const engine = new GameEngine(RoadsAndBoatsRuntime)
    const { game, state: opening } = scenarioFile(scenario)
    playedTogether(opening)
    let state = opening
    const actions: GameAction[] = []
    for (const [index, step] of steps.entries()) {
        const action = {
            id: `step ${index}`,
            gameId: game.id,
            source: ActionSource.User,
            simultaneousGroupId: simultaneousGroupId(new HydratedRoadsAndBoatsGameState(state)),
            ...step
        }
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    return { table: { runtime: RoadsAndBoatsRuntime, game, state }, actions }
}

export function hands(transporterId: string, from: string, to: string, good: Good): Step {
    const [playerId] = transporterId.split(':')
    const goods = [{ good, count: 1 }]
    return { type: ActionType.MoveGoods, playerId, transporterId, from, to, goods }
}

export function goes(transporterId: string, ...places: string[]): Step {
    const [playerId] = transporterId.split(':')
    const path = places.map((place) => ({ place }))
    return { type: ActionType.Move, playerId, transporterId, path, geese: 0 }
}
