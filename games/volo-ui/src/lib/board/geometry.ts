import { flatHexCoordsToCenterPoint, type AxialCoordinates, type Point } from '@tabletop/common'
import { DIRECTIONS, SKY_RADIUS, isPoint } from '@tabletop/volo'

export const SPACING = 60
// A bird's disc: 0.84 of the spacing across, as the nestorgames discs stand on their board
// (measured on a photo of the set), and 0.6 of its radius thick.
export const DISC_RADIUS = SPACING * 0.42
export const DISC_THICKNESS = DISC_RADIUS * 0.6
// A bird's pebble: an egg in plan, its circles drawn on 8% more than the disc's radius, and half
// that thick (as scripts/looks/pieceLight.mjs shapes it).
export const PEBBLE_RADIUS = DISC_RADIUS * 1.08
export const PEBBLE_THICKNESS = PEBBLE_RADIUS * 0.5
// Beyond an outer disc, to the centre of its coordinate label, and from the outermost points
// and labels to the frame's edge.
const LABEL_GAP = SPACING * 0.2
const FRAME_REACH = SPACING * 0.6
const FRAME_MARGIN = SPACING * 0.08

// The board seen from the near side of the table: depth shrinks to TILT of its length, and
// heights show at the matching fraction. Straight down, TILT is 1 and nothing rises.
export const TILT = 0.75

const HEX_DIMENSIONS = { xRadius: SPACING / Math.sqrt(3), yRadius: SPACING / 2 }

// The board's box in board units: its top-left corner and size, and as the SVG's viewBox.
export type Frame = { viewBox: string; x: number; y: number; width: number; height: number }

export class BoardView {
    // How much of a height shows on screen.
    readonly rise: number

    // A turned view sees the board from the far side, half a turn round.
    constructor(
        readonly tilt: number,
        readonly turned = false
    ) {
        this.rise = Math.sqrt(1 - tilt ** 2)
    }

    // The centre of a point on the board's surface, where a disc standing there rests.
    center(coords: AxialCoordinates): Point {
        const point = flatHexCoordsToCenterPoint(coords, HEX_DIMENSIONS)
        const sign = this.turned ? -1 : 1
        return { x: sign * point.x, y: sign * point.y * this.tilt }
    }

    // How far up the screen a height above the board shows.
    height(height: number): number {
        return height * this.rise
    }

    // From an outer point to the coordinate label above or below it, clear of a disc there.
    labelOffset(above: boolean): number {
        return above
            ? -this.height(DISC_THICKNESS) - DISC_RADIUS * this.tilt - LABEL_GAP
            : DISC_RADIUS * this.tilt + LABEL_GAP
    }

    path(points: readonly AxialCoordinates[]): string {
        return (
            points
                .map((coords, index) => {
                    const point = this.center(coords)
                    return `${index === 0 ? 'M' : 'L'}${round(point.x)} ${round(point.y)}`
                })
                .join(' ') + ' Z'
        )
    }

    frame(): Frame {
        const halfWidth = Math.abs(this.center({ q: SKY_RADIUS, r: -3 }).x) + FRAME_REACH
        // The sky is the same shape half a turn round, so the frame is the same either way.
        const reach = Math.abs(this.center({ q: -1, r: SKY_RADIUS }).y)
        const top = -reach + this.labelOffset(true) - LABEL_GAP * 0.4
        const bottom = reach + this.labelOffset(false) + LABEL_GAP * 0.4
        const minY = top - FRAME_MARGIN
        const height = bottom + FRAME_MARGIN - minY
        return {
            viewBox: `${round(-halfWidth)} ${round(minY)} ${round(halfWidth * 2)} ${round(height)}`,
            x: -halfWidth,
            y: minY,
            width: halfWidth * 2,
            height
        }
    }
}

function round(value: number): number {
    return Math.round(value * 100) / 100
}

export const VIEWS = {
    tilted: new BoardView(TILT),
    tiltedTurned: new BoardView(TILT, true),
    flat: new BoardView(1),
    flatTurned: new BoardView(1, true)
}

export function viewOf(flat: boolean, turned: boolean): BoardView {
    if (flat) return turned ? VIEWS.flatTurned : VIEWS.flat
    return turned ? VIEWS.tiltedTurned : VIEWS.tilted
}

// The sky's outline, clockwise from the top: along each edge, and in round each missing corner
// through the point inside it.
export function skyOutline(): AxialCoordinates[] {
    return DIRECTIONS.flatMap((direction, index) => {
        const corner = { q: direction.q * SKY_RADIUS, r: direction.r * SKY_RADIUS }
        const inward = { q: direction.q * (SKY_RADIUS - 1), r: direction.r * (SKY_RADIUS - 1) }
        const previous = DIRECTIONS[(index + 4) % 6]
        const next = DIRECTIONS[(index + 2) % 6]
        const before = { q: corner.q + previous.q, r: corner.r + previous.r }
        const after = { q: corner.q + next.q, r: corner.r + next.r }
        if (!isPoint(before) || !isPoint(after) || !isPoint(inward)) {
            throw Error('A corner has points either side and inside it')
        }
        return [before, inward, after]
    })
}

// The hole at the centre: the six points round it.
export function holeOutline(): AxialCoordinates[] {
    return DIRECTIONS.map((direction) => ({ q: direction.q, r: direction.r }))
}
