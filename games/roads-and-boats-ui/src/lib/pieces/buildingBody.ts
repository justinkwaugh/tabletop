import type { Building } from '@tabletop/roads-and-boats'
import type { Body } from '$lib/map/plot.js'

const MINE = 0.9
const ORE_HEIGHT = 0.4

// The ore left in a mine is written below its picture, which leaves the land beside it as wide as
// a truck.
export function buildingBody({ ore }: Building, size: number): Body {
    const width = ore ? size * MINE : size
    return { width, height: ore ? width * (1 + ORE_HEIGHT) : size }
}
