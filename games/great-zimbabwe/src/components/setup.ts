import { assertExists } from '@tabletop/common'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 5

export const STARTING_CATTLE = 3
export const STARTING_REQUIREMENT = 20
export const MAX_REQUIREMENT = 40

export const TRANSPORT_RANGE = 3
export const HUB_FEE = 1

export const MAX_MONUMENT_LEVEL = 5
export const MONUMENT_VICTORY_POINTS: readonly number[] = [0, 1, 3, 7, 13, 21]

export function monumentVictoryPoints(level: number): number {
    const points = MONUMENT_VICTORY_POINTS[level]
    assertExists(points, `No monument stands at level ${level}`)
    return points
}

export function levelVictoryPoints(level: number): number {
    return monumentVictoryPoints(level) - monumentVictoryPoints(level - 1)
}
