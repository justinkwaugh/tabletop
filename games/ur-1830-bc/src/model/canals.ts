import { Era, ERA_DEFINITIONS } from '../components/eras.js'
import {
    PRINTED_CANALS,
    areNeighbours,
    canalEnds,
    canalId,
    isRiver,
    type CanalId,
    type HexId
} from '../components/map.js'
import { ERIDU_CREW_QUALITY } from '../components/nations.js'
import type { HydratedUrGameState } from './gameState.js'
import { isNationLand } from './land.js'

export function allCanals(state: Pick<HydratedUrGameState, 'canals'>): CanalId[] {
    return [...PRINTED_CANALS, ...state.canals]
}

export function canalConnections(
    state: Pick<HydratedUrGameState, 'canals'>,
    hexId: HexId
): HexId[] {
    return allCanals(state)
        .map(canalEnds)
        .filter(([a, b]) => a === hexId || b === hexId)
        .map(([a, b]) => (a === hexId ? b : a))
}

export function areConnected(state: Pick<HydratedUrGameState, 'canals'>, a: HexId, b: HexId) {
    return allCanals(state).includes(canalId(a, b))
}

// Digging canals: a canal may be dug from an area already containing a river or canal.
function holdsWater(state: HydratedUrGameState, hexId: HexId): boolean {
    return isRiver(hexId) || canalConnections(state, hexId).length > 0
}

// A stretch that starts or ends on a river area, or on land already connected to two or more
// areas, needs a junction there.
function needsJunction(state: HydratedUrGameState, hexId: HexId): boolean {
    return isRiver(hexId) || canalConnections(state, hexId).length >= 2
}

// A crew's digging points; a 1+1 crew has one point for a canal and one for a junction.
export type DiggingBudget =
    | { kind: 'points'; points: number }
    | { kind: 'oneAndOne' }
    | { kind: 'unlimited' }
    | { kind: 'barahshum' }

export function crewBudget(era: Era): DiggingBudget {
    if (era === Era.One) return { kind: 'oneAndOne' }
    const canals = ERA_DEFINITIONS[era].crew.canals
    return canals === 'M' ? { kind: 'unlimited' } : { kind: 'points', points: canals }
}

export const ERIDU_BUDGET: DiggingBudget = { kind: 'points', points: ERIDU_CREW_QUALITY }

export enum PathBlock {
    TooShort = 'tooShort',
    NotAdjacent = 'notAdjacent',
    Repeated = 'repeated',
    NationLand = 'nationLand',
    NoWater = 'noWater',
    RiverToRiver = 'riverToRiver',
    AlreadyDug = 'alreadyDug',
    JunctionInMiddle = 'junctionInMiddle',
    TooLong = 'tooLong'
}

export type PathCost = { canals: number; junctions: number }

export function pathCost(state: HydratedUrGameState, path: HexId[]): PathCost {
    const ends = [path[0], path[path.length - 1]]
    return {
        canals: path.length - 1,
        junctions: ends.filter((hexId) => needsJunction(state, hexId)).length
    }
}

function withinBudget(cost: PathCost, budget: DiggingBudget): boolean {
    switch (budget.kind) {
        case 'points':
            return cost.canals + cost.junctions <= budget.points
        case 'oneAndOne':
            return cost.canals <= 1 && cost.junctions <= 1
        case 'unlimited':
            return true
        case 'barahshum':
            return cost.canals === 1
    }
}

// Digging canals: the path rules of the second edition. Barahshum's canal starts in its own
// homeland, which needs no water yet.
export function pathBlock(
    state: HydratedUrGameState,
    path: HexId[],
    budget: DiggingBudget
): PathBlock | undefined {
    if (path.length < 2) return PathBlock.TooShort
    if (new Set(path).size !== path.length) return PathBlock.Repeated
    for (let index = 1; index < path.length; index++) {
        if (!areNeighbours(path[index - 1], path[index])) return PathBlock.NotAdjacent
    }
    const barahshum = budget.kind === 'barahshum'
    const blocked = path.filter((hexId) => isNationLand(state, hexId))
    if (barahshum ? blocked.length > 1 : blocked.length > 0) return PathBlock.NationLand
    const first = path[0]
    const last = path[path.length - 1]
    if (!barahshum && !holdsWater(state, first) && !holdsWater(state, last)) {
        return PathBlock.NoWater
    }
    if (path.length === 2) {
        if (isRiver(first) && isRiver(last)) return PathBlock.RiverToRiver
        if (areConnected(state, first, last)) return PathBlock.AlreadyDug
    }
    const middle = path.slice(1, -1)
    if (middle.some((hexId) => isRiver(hexId) || canalConnections(state, hexId).length > 0)) {
        return PathBlock.JunctionInMiddle
    }
    if (!withinBudget(pathCost(state, path), budget)) return PathBlock.TooLong
    return undefined
}

export function digPath(state: HydratedUrGameState, path: HexId[]): CanalId[] {
    const dug: CanalId[] = []
    for (let index = 1; index < path.length; index++) {
        const id = canalId(path[index - 1], path[index])
        state.canals.push(id)
        dug.push(id)
    }
    return dug
}
