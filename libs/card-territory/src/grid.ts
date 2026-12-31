import * as Type from 'typebox'
import { DIRECTIONS, type Direction, Facing } from './pyramids.js'

// How far from the first card a board may spread in any direction.
export const COORDINATE_LIMIT = 100

export const Coordinate = Type.Integer({ minimum: -COORDINATE_LIMIT, maximum: COORDINATE_LIMIT })

// A place for a card on the table's grid. Cards lie side by side, so a space's four neighbours
// share its sides.
export type Space = Type.Static<typeof Space>
export const Space = Type.Object({ x: Coordinate, y: Coordinate })

export function isCoordinate(value: number): boolean {
    return Number.isInteger(value) && Math.abs(value) <= COORDINATE_LIMIT
}

export function isSpace(space: Space): boolean {
    return isCoordinate(space.x) && isCoordinate(space.y)
}

export function sameSpace(a: Space, b: Space): boolean {
    return a.x === b.x && a.y === b.y
}

export function spaceOf(space: Space): Space {
    return { x: space.x, y: space.y }
}

export function spaceKey(space: Space): number {
    return (space.x + COORDINATE_LIMIT) * (2 * COORDINATE_LIMIT + 1) + space.y + COORDINATE_LIMIT
}

const OFFSETS: Record<Direction, Space> = {
    [Facing.North]: { x: 0, y: -1 },
    [Facing.East]: { x: 1, y: 0 },
    [Facing.South]: { x: 0, y: 1 },
    [Facing.West]: { x: -1, y: 0 }
}

export function stepFrom(space: Space, direction: Direction, distance = 1): Space {
    const offset = OFFSETS[direction]
    return { x: space.x + offset.x * distance, y: space.y + offset.y * distance }
}

// The direction from one space to a neighbour sharing its side.
export function directionTo(from: Space, to: Space): Direction | undefined {
    return DIRECTIONS.find((direction) => sameSpace(stepFrom(from, direction), to))
}

export function neighbours(space: Space): Space[] {
    return DIRECTIONS.map((direction) => stepFrom(space, direction))
}

export function areNeighbours(a: Space, b: Space): boolean {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
}

// The four spaces touching this one only at a corner.
export function cornerNeighbours(space: Space): Space[] {
    return [
        { x: space.x - 1, y: space.y - 1 },
        { x: space.x + 1, y: space.y - 1 },
        { x: space.x + 1, y: space.y + 1 },
        { x: space.x - 1, y: space.y + 1 }
    ]
}

// Whether the spaces form one group, joined side to side, or also corner to corner.
export function isConnected(spaces: readonly Space[], throughCorners = false): boolean {
    const [first] = spaces
    if (first === undefined) return true
    const keys = new Set(spaces.map(spaceKey))
    const reached = new Set([spaceKey(first)])
    const frontier: Space[] = [first]
    for (let space = frontier.pop(); space !== undefined; space = frontier.pop()) {
        const touching = throughCorners
            ? [...neighbours(space), ...cornerNeighbours(space)]
            : neighbours(space)
        for (const next of touching) {
            const key = spaceKey(next)
            if (!keys.has(key) || reached.has(key)) continue
            reached.add(key)
            frontier.push(next)
        }
    }
    return reached.size === keys.size
}
