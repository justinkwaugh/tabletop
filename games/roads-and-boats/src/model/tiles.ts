import * as Type from 'typebox'
import { assert, type AxialCoordinates } from '@tabletop/common'
import { Terrain } from '../components/terrain.js'

// "q,r" in axial coordinates. Every map is laid with a corner of the hexes at the top.
export type TileId = Type.Static<typeof TileId>
export const TileId = Type.String()

// Sides are numbered clockwise from the east: E, SE, SW, W, NW, NE.
export type Side = number
export const SIDES: readonly Side[] = [0, 1, 2, 3, 4, 5]

export type Tile = Type.Static<typeof Tile>
export const Tile = Type.Object({
    id: TileId,
    terrain: Type.Enum(Terrain),
    rivers: Type.Optional(Type.Array(Type.Array(Type.Integer())))
})

const OFFSETS: readonly AxialCoordinates[] = [
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 }
]

export function tileId({ q, r }: AxialCoordinates): TileId {
    return `${q},${r}`
}

export function tileCoords(id: TileId): AxialCoordinates {
    const [q, r] = id.split(',').map(Number)
    assert(Number.isInteger(q) && Number.isInteger(r), `${id} is not a tile`)
    return { q, r }
}

export function acrossSide(id: TileId, side: Side): TileId {
    const { q, r } = tileCoords(id)
    const offset = OFFSETS[side]
    return tileId({ q: q + offset.q, r: r + offset.r })
}

export function oppositeSide(side: Side): Side {
    return (side + 3) % 6
}

// "q,r:side", named from the tile of which it is the E, SE or SW side.
export type EdgeId = Type.Static<typeof EdgeId>
export const EdgeId = Type.String()

export function edgeId(id: TileId, side: Side): EdgeId {
    return side < 3 ? `${id}:${side}` : `${acrossSide(id, side)}:${oppositeSide(side)}`
}

export function edgeSides(
    edge: EdgeId
): [{ tile: TileId; side: Side }, { tile: TileId; side: Side }] {
    const [tile, text] = edge.split(':')
    const side = Number(text)
    assert(side >= 0 && side < 3, `${edge} is not an edge`)
    return [
        { tile, side },
        { tile: acrossSide(tile, side), side: oppositeSide(side) }
    ]
}
