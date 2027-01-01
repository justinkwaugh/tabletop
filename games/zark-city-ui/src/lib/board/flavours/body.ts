import type { Point } from '@tabletop/common'
import type { PyramidSize } from '@tabletop/card-territory'
import {
    type BoardView,
    fx,
    hull,
    plasticColor,
    project,
    PYRAMID_BASE,
    PYRAMID_HEIGHT,
    type PyramidColor
} from '@tabletop/card-territory-ui'

// A pyramid as it stands on the board, for a flavour that takes it apart. Heights are in the
// pyramid's own units, up from its foot.
export type Body = {
    pieceId: number
    at: Point
    size: PyramidSize
    color: PyramidColor
    yaw: number
    scale: number
    // How far the outline round its foot reaches.
    reach: number
    // The middle and the side of the card it stands on.
    card: Point
    side: number
}

export const tallOf = ({ size }: { size: PyramidSize }) => PYRAMID_HEIGHT[size]

// The corners of a pyramid's body at a height, `out` past its faces, about its foot.
export function sectionOf(body: Body, view: BoardView, z: number, out = 0): Point[] {
    const half = (PYRAMID_BASE[body.size] / 2) * Math.max(0, 1 - z / tallOf(body)) + out
    return [0, 1, 2, 3].map((index) => {
        const turn = body.yaw + Math.PI / 4 + (index * Math.PI) / 2
        const far = half * Math.SQRT2
        return project(view, [Math.cos(turn) * far, Math.sin(turn) * far, z])
    })
}

// The part of a pyramid above a height, for its stance's clip.
const WHOLE = 'M-400 -400H400V400H-400Z'
export function above(body: Body, view: BoardView, z: number): string {
    if (z <= 0) return WHOLE
    if (z >= tallOf(body)) return ''
    const tip = project(view, [0, 0, tallOf(body) + 4])
    return fx.polygon(hull([...sectionOf(body, view, z, 1), tip]))
}

export function between(body: Body, view: BoardView, low: number, high: number): string {
    return low >= high ? '' : above(body, view, low) + above(body, view, high)
}

// The plastic at its darkest, for edges.
export function edgeColor(color: PyramidColor): string {
    const parts = plasticColor(color, 'deep').match(/[\d.]+/g) ?? []
    return `rgb(${parts.map((part) => Math.round(Number(part) * 0.55)).join(' ')})`
}
