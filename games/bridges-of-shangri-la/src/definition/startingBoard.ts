import { assertExists, range } from '@tabletop/common'
import { createVillage } from '../components/village.js'
import type { BridgesGameBoard } from '../components/gameBoard.js'

export const BRIDGES: readonly (readonly [number, number])[] = [
    [0, 1],
    [0, 3],
    [0, 4],
    [0, 6],
    [1, 2],
    [1, 5],
    [2, 5],
    [2, 9],
    [3, 4],
    [3, 6],
    [3, 10],
    [4, 5],
    [4, 7],
    [5, 8],
    [6, 10],
    [7, 8],
    [7, 10],
    [7, 11],
    [8, 9],
    [8, 12],
    [9, 12],
    [10, 11],
    [11, 12]
]

const VILLAGES = 13
const PEACE_MARKERS = 11

const VILLAGES_STARTING_AT_PEACE: Record<number, readonly number[]> = {
    2: [0, 1, 2],
    3: [2],
    4: []
}

function startingPeace(playerCount: number): readonly number[] {
    const villages = VILLAGES_STARTING_AT_PEACE[playerCount]
    assertExists(villages, `No setup for ${playerCount} players`)
    return villages
}

export function startingPeaceMarkers(playerCount: number): number {
    return PEACE_MARKERS - startingPeace(playerCount).length
}

export function startingBoard(playerCount: number): BridgesGameBoard {
    const peaceful = startingPeace(playerCount)
    const neighborsOf = (village: number) =>
        BRIDGES.filter((bridge) => !bridge.some((end) => peaceful.includes(end)))
            .filter((bridge) => bridge.includes(village))
            .map(([a, b]) => (a === village ? b : a))
            .toSorted((a, b) => a - b)
    return {
        villages: range(0, VILLAGES).map((village) =>
            createVillage(neighborsOf(village), peaceful.includes(village))
        )
    }
}
