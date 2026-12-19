import type { Point } from '@tabletop/common'
import { CELL, DIAMOND_REACH, GROOVE_HALF } from './geometry.js'

// A space's face from its centre, up to the grooves round it, the diamonds at its corners cut away.
export function spaceFace(): Point[] {
    const edge = CELL / 2 - GROOVE_HALF
    const cut = CELL / 2 - (DIAMOND_REACH - GROOVE_HALF)
    const quarter = [
        { x: cut, y: -edge },
        { x: edge, y: -cut }
    ]
    return [0, 1, 2, 3].flatMap((turn) => quarter.map((point) => turned(point, turn)))
}

// On the points, a tile round the crossing, clear of a square stone's sides and of the next
// point's tile, outlined as there are no lines there for it to end at.
export const POINT_TILE = { half: 44, corner: 12 }

// `reach` runs from the first point's centre to the last's, the tile stretched into a strip along
// it; offsets are from the first point.
export function pointStrip(reach: Point = { x: 0, y: 0 }): Point[] {
    return roundedStrip(reach, POINT_TILE.half, POINT_TILE.corner)
}

const CORNERS = [
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 }
]

function roundedStrip(reach: Point, half: number, corner: number, steps = 6): Point[] {
    const straight = {
        x: Math.abs(reach.x) / 2 + half - corner,
        y: Math.abs(reach.y) / 2 + half - corner
    }
    return CORNERS.flatMap((sign, turn) =>
        Array.from({ length: steps + 1 }, (_, index) => {
            const angle = -Math.PI / 2 + ((turn + index / steps) * Math.PI) / 2
            return {
                x: reach.x / 2 + sign.x * straight.x + corner * Math.cos(angle),
                y: reach.y / 2 + sign.y * straight.y + corner * Math.sin(angle)
            }
        })
    )
}

function turned(point: Point, quarters: number): Point {
    let { x, y } = point
    for (let index = 0; index < quarters; index++) [x, y] = [-y, x]
    return { x, y }
}
