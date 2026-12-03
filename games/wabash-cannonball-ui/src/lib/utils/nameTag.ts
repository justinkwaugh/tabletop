import type { Point } from '@tabletop/common'
import { MAP_HEXES, type MapHex } from '@tabletop/wabash-cannonball'
import { BOARD_HEIGHT, BOARD_WIDTH, HEX_RADIUS, hexCenter } from './boardGeometry.js'
import type { BoardRect } from './pickFocus.js'

// A city's name tag, in map units: a panel-coloured tag whose pointer touches the hex's top
// edge; text about 0.56 of its size wide per letter.
export const NAME_TAG = { size: 12, height: 19, padding: 7, glyph: 0.56, pointer: 6, notch: 5 }

export type NameTag = {
    box: BoardRect
    path: string
    textX: number
    textY: number
    below: boolean
}

const HALF_HEIGHT = (Math.sqrt(3) / 2) * HEX_RADIUS
const BOARD: BoardRect = { x: 0, y: 0, width: BOARD_WIDTH, height: BOARD_HEIGHT }

function clamp(value: number, low: number, high: number): number {
    return Math.min(Math.max(value, low), Math.max(low, high))
}

function intersect(a: BoardRect, b: BoardRect): BoardRect {
    const x = Math.max(a.x, b.x)
    const y = Math.max(a.y, b.y)
    const right = Math.min(a.x + a.width, b.x + b.width)
    const bottom = Math.min(a.y + a.height, b.y + b.height)
    return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) }
}

export function nameTagWidth(name: string): number {
    return name.length * NAME_TAG.size * NAME_TAG.glyph + 2 * NAME_TAG.padding
}

// Where a hex's name tag sits in the part of the board on screen: above the hex, or below it
// where the view's top edge would cut it; moved in from the view's sides, its pointer kept over
// the hex.
export function nameTagLayout(name: string, center: Point, view: BoardRect = BOARD): NameTag {
    const shown = intersect(view, BOARD)
    const width = nameTagWidth(name)
    const { height, pointer, notch } = NAME_TAG
    const above = center.y - HALF_HEIGHT - pointer - height
    const below = above < shown.y
    const top = below ? center.y + HALF_HEIGHT + pointer : above
    const left = clamp(center.x - width / 2, shown.x, shown.x + shown.width - width)
    const right = left + width
    const bottom = top + height
    const tip = clamp(center.x, left + notch + 2, right - notch - 2)
    const path = below
        ? `M${left} ${top} H${tip - notch} L${tip} ${top - pointer} L${tip + notch} ${top} H${right} V${bottom} H${left} Z`
        : `M${left} ${top} H${right} V${bottom} H${tip + notch} L${tip} ${bottom + pointer} L${tip - notch} ${bottom} H${left} Z`
    return {
        box: { x: left, y: top, width, height },
        path,
        textX: left + width / 2,
        textY: top + height / 2 + 0.35 * NAME_TAG.size,
        below
    }
}

const CENTRES = MAP_HEXES.map((hex) => ({ hex, center: hexCenter(hex) }))

// The named hex (a city) under a point on the board: the hex whose centre is nearest, if the
// point is inside it and it has a name.
export function namedHexAt(point: Point): MapHex | undefined {
    let nearest: { hex: MapHex; distance: number } | undefined
    for (const { hex, center } of CENTRES) {
        const distance = Math.hypot(point.x - center.x, point.y - center.y)
        if (!nearest || distance < nearest.distance) nearest = { hex, distance }
    }
    return nearest && nearest.distance <= HEX_RADIUS && nearest.hex.name ? nearest.hex : undefined
}
