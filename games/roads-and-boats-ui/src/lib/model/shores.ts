import {
    Terrain,
    plain,
    tileOf,
    type Good,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type PlaceId,
    type TileId,
    type Water
} from '@tabletop/roads-and-boats'
import { middleOf } from '$lib/map/anatomy.js'
import { sideMiddle, tileCenter, type Point } from '$lib/map/geometry.js'
import { byWorth } from './worth.js'

export type ShorePile = { readonly place: PlaceId; readonly good: Good; readonly count: number }

// The land of a tile on one side of its rivers.
export type Shore = {
    readonly place: PlaceId
    // Seen from the middle of the tile.
    readonly at: Point
    readonly piles: readonly ShorePile[]
}

// From west to east, as they lie on the map.
export function shoresOf(state: HydratedRoadsAndBoatsGameState, land: Land, tile: TileId): Shore[] {
    const center = tileCenter(tile)
    return land
        .banks(tile)
        .map((place) => {
            const { x, y } = middleOf(land, place)
            return {
                place,
                at: { x: x - center.x, y: y - center.y },
                piles: byWorth(plain(state.goodsAt(place))).map(({ good, count }) => ({
                    place,
                    good,
                    count
                }))
            }
        })
        .toSorted((a, b) => a.at.x - b.at.x)
}

// The moat of a city is no river.
export function riversOf(land: Land, tile: TileId): readonly Water[] {
    return land.terrain(tile) === Terrain.City ? [] : land.waters(tile)
}

// The water that parts one shore from the next, for each pair of neighbors.
export function watersBetween(land: Land, tile: TileId, shores: readonly Shore[]): PlaceId[][] {
    const gaps = shores.slice(1).map((): PlaceId[] => [])
    for (const { id, banks } of riversOf(land, tile)) {
        const gap = gaps.findIndex((_, index) =>
            [shores[index], shores[index + 1]].every(({ place }) => banks.includes(place))
        )
        gaps[Math.max(gap, 0)]?.push(id)
    }
    return gaps
}

// Where a river that rises on the tile leaves it.
export type Outlet = { readonly isWest: boolean; readonly isNorth: boolean }

export function outletOf(land: Land, tile: TileId): Outlet | undefined {
    const [river] = riversOf(land, tile)
    if (river?.sides.length !== 1) return undefined
    const { x, y } = sideMiddle(river.sides[0])
    return { isWest: x < 0, isNorth: y < -1 }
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

// Where bridges cross the river: over its course, above or below its fork, or over the arm.
export type Crossing = 'course' | 'above' | 'below' | 'arm'

export function crossingsOf(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    { west, east }: Pick<Sides, 'west' | 'east'>
): Crossing[] {
    const isBridged = (one: Shore, other: Shore) =>
        land
            .bridgeSites(tileOf(one.place))
            .some(
                ({ id, banks }) =>
                    state.bridges.includes(id) &&
                    [one, other].every(({ place }) => banks.includes(place))
            )
    if (west.length === 0 || east.length === 0) return []
    const [parted, across] = west.length > 1 ? [west, east] : [east, west]
    if (parted.length < 2) return isBridged(parted[0], across[0]) ? ['course'] : []
    const spots: readonly (readonly [Crossing, Shore, Shore])[] = [
        ['above', parted[0], across[0]],
        ['below', parted[1], across[0]],
        ['arm', parted[0], parted[1]]
    ]
    return spots.flatMap(([crossing, one, other]) => (isBridged(one, other) ? [crossing] : []))
}
