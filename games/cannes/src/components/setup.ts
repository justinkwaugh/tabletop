import type { Hex } from './hexes.js'

export const TILES_DRAWN = 3
export const RODS_PER_PLAYER = 5
export const RODS_PER_TURN = 2
export const CIGAR_COUNT = 10
export const PEOPLE_PER_CIGAR = 2
export const SCHEDULE_DAYS = 5
export const STORED_TILE_DAYS = 2
export const POPULARITY_START = 13
export const POPULARITY_MIN = 6
export const POPULARITY_MAX = 15
export const PRE_RELEASE_PROFIT = 4

const PROMENADE: readonly Hex[] = [
    { q: 0, r: 0 },
    { q: 1, r: 0 }
]
const SECOND_PROMENADE: readonly Hex[] = [
    { q: -1, r: 1 },
    { q: 0, r: 1 }
]

export function cannesTiles(playerCount: number): readonly (readonly Hex[])[] {
    return playerCount >= 4 ? [PROMENADE, SECOND_PROMENADE] : [PROMENADE]
}
