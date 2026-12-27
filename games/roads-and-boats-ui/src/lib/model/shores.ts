import {
    joinedBanks,
    plain,
    type Good,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type PlaceId,
    type TileId
} from '@tabletop/roads-and-boats'
import { middleOf } from '$lib/map/anatomy.js'
import { tileCenter, type Point } from '$lib/map/geometry.js'
import { byWorth } from './worth.js'

export type ShorePile = { readonly place: PlaceId; readonly good: Good; readonly count: number }

// The land of a tile on one side of its rivers. A bridge makes one shore of two banks.
export type Shore = {
    readonly places: readonly PlaceId[]
    // Seen from the middle of the tile.
    readonly at: Point
    readonly piles: readonly ShorePile[]
}

// From west to east, as they lie on the map.
export function shoresOf(state: HydratedRoadsAndBoatsGameState, land: Land, tile: TileId): Shore[] {
    const joined: PlaceId[][] = []
    for (const place of land.banks(tile)) {
        if (joined.some((places) => places.includes(place))) continue
        joined.push([...joinedBanks(state, place, land)])
    }
    const center = tileCenter(tile)
    return joined
        .map((places) => {
            const { x, y } = middleOf(land, places[0])
            return {
                places,
                at: { x: x - center.x, y: y - center.y },
                piles: places.flatMap((place) =>
                    byWorth(plain(state.goodsAt(place))).map(({ good, count }) => ({
                        place,
                        good,
                        count
                    }))
                )
            }
        })
        .toSorted((a, b) => a.at.x - b.at.x)
}

export type Sides = {
    readonly west: readonly Shore[]
    readonly east: readonly Shore[]
    // The side where an arm of the river parts two banks.
    readonly arm?: 'west' | 'east'
}

// The banks of one river on either side of it, each from north to south.
export function sidesOf(shores: readonly Shore[]): Sides {
    const wanted = shores.filter(({ at }) => at.x < 0).length
    const split = Math.min(Math.max(wanted, 1), shores.length - 1)
    const downward = (side: readonly Shore[]) => side.toSorted((a, b) => a.at.y - b.at.y)
    const west = downward(shores.slice(0, split))
    const east = downward(shores.slice(split))
    return { west, east, arm: west.length > 1 ? 'west' : east.length > 1 ? 'east' : undefined }
}
