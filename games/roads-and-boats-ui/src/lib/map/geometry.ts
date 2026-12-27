import {
    acrossSide,
    edgeSides,
    tileCoords,
    type EdgeId,
    type Side,
    type TileId
} from '@tabletop/roads-and-boats'

export type Point = { readonly x: number; readonly y: number }

// A tile as drawn, a corner at the top. Every measure on the board is in these units.
export const TILE_WIDTH = 356
export const TILE_RADIUS = TILE_WIDTH / Math.sqrt(3)
export const TILE_HEIGHT = TILE_RADIUS * 2

const HALF_WIDTH = TILE_WIDTH / 2

export function atAngle(degrees: number, distance: number): Point {
    const radians = (degrees * Math.PI) / 180
    return { x: Math.cos(radians) * distance, y: Math.sin(radians) * distance }
}

export function add(a: Point, b: Point): Point {
    return { x: a.x + b.x, y: a.y + b.y }
}

export function toward(from: Point, to: Point, share: number): Point {
    return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
}

export function distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y)
}

export function rotate({ x, y }: Point, degrees: number): Point {
    const radians = (degrees * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    return { x: x * cos - y * sin, y: x * sin + y * cos }
}

export function tileCenter(id: TileId): Point {
    const { q, r } = tileCoords(id)
    return { x: TILE_WIDTH * (q + r / 2), y: TILE_RADIUS * 1.5 * r }
}

export function sideAngle(side: Side): number {
    return side * 60
}

export function sideMiddle(side: Side, beyond = 0): Point {
    return atAngle(sideAngle(side), HALF_WIDTH + beyond)
}

// A step along a side, clockwise.
export function alongSide(side: Side, distance: number): Point {
    return atAngle(sideAngle(side) + 90, distance)
}

export function edgeMiddle(edge: EdgeId): Point {
    const [{ tile, side }] = edgeSides(edge)
    return add(tileCenter(tile), sideMiddle(side))
}

// The line between two tiles, corner to corner.
export function edgePath(edge: EdgeId): string {
    const [{ side }] = edgeSides(edge)
    const middle = edgeMiddle(edge)
    const [from, to] = [-TILE_RADIUS / 2, TILE_RADIUS / 2].map((shift) =>
        add(middle, alongSide(side, shift))
    )
    return `M${rounded(from.x)} ${rounded(from.y)}L${rounded(to.x)} ${rounded(to.y)}`
}

const CORNER_ANGLES = [30, 90, 150, 210, 270, 330] as const

export function hexCorners(inset = 0): Point[] {
    const radius = TILE_RADIUS - inset
    return CORNER_ANGLES.map((angle) => atAngle(angle, radius))
}

function rounded(value: number): number {
    return Math.round(value * 10) / 10
}

export function pointsText(points: readonly Point[]): string {
    return points.map(({ x, y }) => `${rounded(x)},${rounded(y)}`).join(' ')
}

export function loopPath(points: readonly Point[]): string {
    return `M${points.map(({ x, y }) => `${rounded(x)} ${rounded(y)}`).join('L')}Z`
}

export function hexPath(id: TileId, inset = 0): string {
    const center = tileCenter(id)
    return loopPath(hexCorners(inset).map((corner) => add(center, corner)))
}

export function isInside(point: Point, loop: readonly Point[]): boolean {
    let inside = false
    for (const [index, a] of loop.entries()) {
        const b = loop[(index + 1) % loop.length]
        if (a.y > point.y === b.y > point.y) continue
        if (point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
    }
    return inside
}

export type Box = {
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
}

export function boxOf(tiles: Iterable<TileId>, margin = 0): Box {
    const centers = [...tiles].map(tileCenter)
    const left = Math.min(...centers.map(({ x }) => x)) - HALF_WIDTH - margin
    const right = Math.max(...centers.map(({ x }) => x)) + HALF_WIDTH + margin
    const top = Math.min(...centers.map(({ y }) => y)) - TILE_RADIUS - margin
    const bottom = Math.max(...centers.map(({ y }) => y)) + TILE_RADIUS + margin
    return { x: left, y: top, width: right - left, height: bottom - top }
}

export function tilesAround(id: TileId): TileId[] {
    return [id, ...[0, 1, 2, 3, 4, 5].map((side) => acrossSide(id, side))]
}
