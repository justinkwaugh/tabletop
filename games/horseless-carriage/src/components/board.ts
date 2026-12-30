export const MARKET_SIZE = 8
export const QUADRANT_SIZE = 4
export const NICHES_PER_SPEC = 2
export const SEGMENT_STARTS = [0, 4, 8, 12] as const
export const PRICES = [6, 4, 3, 2] as const
export const BUYERS_PER_SPARK = 2

export const QUADRANTS = [1, 2, 3, 4] as const
export type QuadrantId = (typeof QUADRANTS)[number]
export const QUADRANT_NAMES: Record<QuadrantId, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

export const FLOOR_EXPANSIONS = 6
export const LAST_YEAR = FLOOR_EXPANSIONS + 1

const CLOCKS_PER_PLAYER = 8
export function startingClocks(playerCount: number): number {
    return CLOCKS_PER_PLAYER * playerCount
}

export function segmentOf(x: number, y: number): number {
    return SEGMENT_STARTS.findLastIndex((start) => x + y >= start)
}
