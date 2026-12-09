import { assertExists } from '@tabletop/common'
import { HexKind, mapHex, type HexId } from '../components/map.js'
import {
    RailroadId,
    buildableCubes,
    railroadDefinition,
    startCityRailroad
} from '../components/railroads.js'
import {
    MINE_DEVELOPMENT_GAIN,
    MINE_INCOME,
    industrialCityAt,
    industrialIncome
} from '../components/rules.js'
import type { WabashGameState } from './gameState.js'
import type { RailroadState } from './railroadState.js'

export type BoardState = Pick<WabashGameState, 'railroads' | 'developed' | 'industry'>

export function findRailroad(board: BoardState, id: RailroadId): RailroadState {
    const railroad = board.railroads.find((candidate) => candidate.id === id)
    assertExists(railroad, `No railroad ${id} in the game`)
    return railroad
}

export function occupants(board: BoardState, hexId: HexId): RailroadId[] {
    return board.railroads
        .filter((railroad) => railroad.track.includes(hexId))
        .map((railroad) => railroad.id)
}

export function sharesSold(railroad: RailroadState): number {
    return Object.values(railroad.shares).reduce((sold, held) => sold + held, 0)
}

export function sharesHeld(railroad: RailroadState, playerId: string): number {
    return railroad.shares[playerId] ?? 0
}

export function holdsShare(railroad: RailroadState, playerId: string): boolean {
    return sharesHeld(railroad, playerId) > 0
}

export function addShare(railroad: RailroadState, playerId: string) {
    railroad.shares[playerId] = sharesHeld(railroad, playerId) + 1
}

export function isDeveloped(board: BoardState, hexId: HexId): boolean {
    return board.developed.includes(hexId)
}

// Rulings, buildable cubes: a railroad's start-city cube is never built.
export function cubesLeft(railroad: RailroadState): number {
    const built = Math.max(railroad.track.length - 1, 0)
    return buildableCubes(railroad.id) - built
}

// Expansion: what a hex adds to the income of a railroad there.
export function hexIncome(board: BoardState, hexId: HexId): number {
    const hex = mapHex(hexId)
    switch (hex.kind) {
        case HexKind.Farm:
        case HexKind.Timber:
            return 0
        case HexKind.Mine:
            return isDeveloped(board, hexId) ? MINE_INCOME + MINE_DEVELOPMENT_GAIN : MINE_INCOME
        case HexKind.City:
        case HexKind.Chicago: {
            const income = hex.income
            assertExists(income, `${hexId} prints no income`)
            return isDeveloped(board, hexId) ? income.developed : income.undeveloped
        }
        case HexKind.IndustrialCity: {
            const city = industrialCityAt(hexId)
            return industrialIncome(city, board.industry[city])
        }
        case HexKind.StartCity: {
            const railroadId = startCityRailroad(hexId)
            assertExists(railroadId, `${hexId} is no railroad's start city`)
            const income = railroadDefinition(railroadId).startIncome
            assertExists(income, `${railroadId} has no start income`)
            return income
        }
    }
}

// Expansion and Development: income is the sum of the hexes a railroad is in.
export function railroadIncome(board: BoardState, id: RailroadId): number {
    return findRailroad(board, id).track.reduce((sum, hexId) => sum + hexIncome(board, hexId), 0)
}
