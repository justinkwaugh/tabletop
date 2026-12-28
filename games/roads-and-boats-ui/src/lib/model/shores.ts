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

export type Shore = {
    readonly place: PlaceId
    readonly at: Point
    readonly piles: readonly ShorePile[]
}

// From west to east, each beside those it shares a river with.
export function shoresOf(state: HydratedRoadsAndBoatsGameState, land: Land, tile: TileId): Shore[] {
    const center = tileCenter(tile)
    const shores = land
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
    const rivers = riversOf(land, tile)
    const between = shores.filter(({ place }) => rivers.every(({ banks }) => banks.includes(place)))
    if (rivers.length < 2 || between.length === 0) return shores
    const [first, ...others] = shores.filter((shore) => !between.includes(shore))
    return [first, ...between, ...others]
}

// The moat of a city is no river.
export function riversOf(land: Land, tile: TileId): readonly Water[] {
    return land.terrain(tile) === Terrain.City ? [] : land.waters(tile)
}

function riverPlaces(land: Land, tile: TileId): PlaceId[] {
    return riversOf(land, tile).map(({ id }) => id)
}

export function watersBetween(land: Land, tile: TileId, shores: readonly Shore[]): PlaceId[][] {
    const gaps = shores.slice(1).map((): PlaceId[] => [])
    for (const { id, banks } of riversOf(land, tile)) {
        const gap = gaps.findIndex((_, index) =>
            [shores[index], shores[index + 1]].every(({ place }) => banks.includes(place))
        )
        if (gap >= 0) gaps[gap].push(id)
    }
    return gaps
}

export type Spring = { readonly isWest: boolean; readonly leaves: 'north' | 'south' }

export function springOf(land: Land, tile: TileId): Spring | undefined {
    const [river] = riversOf(land, tile)
    if (river?.sides.length !== 1) return undefined
    const { x, y } = sideMiddle(river.sides[0])
    return { isWest: x < 0, leaves: y < -1 ? 'north' : 'south' }
}

export type Sides = {
    readonly west: readonly Shore[]
    readonly east: readonly Shore[]
    readonly arm?: 'west' | 'east'
}

export function sidesOf(shores: readonly Shore[]): Sides {
    const wanted = shores.filter(({ at }) => at.x < 0).length
    const split = Math.min(Math.max(wanted, 1), shores.length - 1)
    const downward = (side: readonly Shore[]) => side.toSorted((a, b) => a.at.y - b.at.y)
    const west = downward(shores.slice(0, split))
    const east = downward(shores.slice(split))
    return { west, east, arm: west.length > 1 ? 'west' : east.length > 1 ? 'east' : undefined }
}

export function forkOf(land: Land, tile: TileId, shores: readonly Shore[]): Sides | undefined {
    const isForked = shores.length > 2 && riversOf(land, tile).length === 1
    return isForked ? sidesOf(shores) : undefined
}

export type BridgeSpot = 'course' | 'above' | 'below' | 'arm'

export function bridgesBetween(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    { west, east }: Pick<Sides, 'west' | 'east'>
): BridgeSpot[] {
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
    const spots: readonly (readonly [BridgeSpot, Shore, Shore])[] = [
        ['above', parted[0], across[0]],
        ['below', parted[1], across[0]],
        ['arm', parted[0], parted[1]]
    ]
    return spots.flatMap(([spot, one, other]) => (isBridged(one, other) ? [spot] : []))
}

export type Across = {
    readonly shores: readonly Shore[]
    readonly waters: readonly PlaceId[]
    readonly bridges: readonly BridgeSpot[]
}

// The tile as seen from one of its banks.
export type Standpoint = {
    readonly own?: Shore
    readonly isWest: boolean
    readonly north: readonly Shore[]
    readonly south: readonly Shore[]
    readonly fork?: Sides
    readonly across: Across
    // On the other side of the bank, where it lies between two rivers.
    readonly behind?: Across
}

export function standpointOf(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    tile: TileId,
    own: Shore | undefined
): Standpoint {
    const shores = shoresOf(state, land, tile)
    const at = shores.findIndex(({ place }) => place === own?.place)
    const alone = { own, north: [], south: [] }
    if (own === undefined || shores.length < 2) {
        const across = { shores: [], waters: riverPlaces(land, tile), bridges: [] }
        return { ...alone, isWest: springOf(land, tile)?.isWest === false, across }
    }
    const fork = forkOf(land, tile, shores)
    if (fork) return besideFork(state, land, tile, own, fork)
    const isWest = at === 0
    const beyond = (others: readonly Shore[], west: Shore, east: Shore): Across => ({
        shores: others,
        waters: watersBetween(land, tile, [west, east]).flat(),
        bridges: bridgesBetween(state, land, { west: [west], east: [east] })
    })
    const eastward = () => beyond(shores.slice(at + 1), own, shores[at + 1])
    if (isWest) return { ...alone, isWest, across: eastward() }
    const across = beyond(shores.slice(0, at), shores[at - 1], own)
    const isBetween = at < shores.length - 1
    return { ...alone, isWest, across, ...(isBetween ? { behind: eastward() } : {}) }
}

function besideFork(
    state: HydratedRoadsAndBoatsGameState,
    land: Land,
    tile: TileId,
    { place }: Shore,
    fork: Sides
): Standpoint {
    const isWest = fork.west.some((shore) => shore.place === place)
    const [beside, others] = isWest ? [fork.west, fork.east] : [fork.east, fork.west]
    const at = beside.findIndex((shore) => shore.place === place)
    return {
        own: beside[at],
        isWest,
        north: beside.slice(0, at),
        south: beside.slice(at + 1),
        fork,
        across: {
            shores: others,
            waters: riverPlaces(land, tile),
            bridges: bridgesBetween(state, land, fork)
        }
    }
}
