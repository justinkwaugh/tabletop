import * as Type from 'typebox'
import {
    addAxial,
    assert,
    ClockwisePointyHexDirections,
    PointyNeighborOffsets,
    type AxialCoordinates
} from '@tabletop/common'

export type Hex = AxialCoordinates
export const Hex = Type.Object({ q: Type.Integer(), r: Type.Integer() })

// The sides of a hex, clockwise from the east. A tile turned one step clockwise has what was on
// side 0 on side 1.
export type Side = 0 | 1 | 2 | 3 | 4 | 5
export const Side = Type.Union([
    Type.Literal(0),
    Type.Literal(1),
    Type.Literal(2),
    Type.Literal(3),
    Type.Literal(4),
    Type.Literal(5)
])
export const ALL_SIDES: readonly Side[] = [0, 1, 2, 3, 4, 5]
export const SIDE_COUNT = ALL_SIDES.length

export function isSide(value: number): value is Side {
    return Number.isInteger(value) && value >= 0 && value < SIDE_COUNT
}

export function turnSide(side: Side, turns: number): Side {
    const turned = (((side + turns) % SIDE_COUNT) + SIDE_COUNT) % SIDE_COUNT
    assert(isSide(turned), `No side ${turned}`)
    return turned
}

export function oppositeSide(side: Side): Side {
    return turnSide(side, 3)
}

export function hexKey({ q, r }: Hex): string {
    return `${q},${r}`
}

export function neighborAt(hex: Hex, side: Side): Hex {
    return addAxial(hex, PointyNeighborOffsets[ClockwisePointyHexDirections[side]])
}

// Two neighboring hexes, named by the one whose side 0, 1 or 2 they share. Every pair has one name.
export type Link = Type.Static<typeof Link>
export const Link = Type.Object({
    q: Type.Integer(),
    r: Type.Integer(),
    side: Type.Union([Type.Literal(0), Type.Literal(1), Type.Literal(2)])
})

export function linkFrom(hex: Hex, side: Side): Link {
    if (side === 0 || side === 1 || side === 2) return { q: hex.q, r: hex.r, side }
    const other = neighborAt(hex, side)
    const back = oppositeSide(side)
    assert(back === 0 || back === 1 || back === 2, 'One of the two sides names the link')
    return { q: other.q, r: other.r, side: back }
}

export function linkEnds(link: Link): [Hex, Hex] {
    const hex = { q: link.q, r: link.r }
    return [hex, neighborAt(hex, link.side)]
}

export function linkKey(link: Link): string {
    return `${link.q},${link.r},${link.side}`
}

export function sameLink(a: Link, b: Link): boolean {
    return a.q === b.q && a.r === b.r && a.side === b.side
}
