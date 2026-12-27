import * as Type from 'typebox'
import { FlatNeighborOffsets, addAxial, assert, type AxialCoordinates } from '@tabletop/common'

// "q,r" in axial coordinates.
export type HexId = Type.Static<typeof HexId>
export const HexId = Type.String()

export function hexId(hex: AxialCoordinates): HexId {
    return `${hex.q},${hex.r}`
}

export function hexCoords(id: HexId): AxialCoordinates {
    const [q, r] = id.split(',').map(Number)
    assert(Number.isInteger(q) && Number.isInteger(r), `${id} is not a hex`)
    return { q, r }
}

export function adjacentHexes(id: HexId): HexId[] {
    const hex = hexCoords(id)
    return Object.values(FlatNeighborOffsets).map((offset) => hexId(addAxial(hex, offset)))
}

export function cityHexes(center: HexId): HexId[] {
    return [center, ...adjacentHexes(center)]
}
