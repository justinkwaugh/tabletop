import { calculateHexGeometry, type Point } from '@tabletop/common'
import { MAP_HEXES, MAP_ORIENTATION, type MapHex } from '@tabletop/wabash-cannonball'

export const HEX_RADIUS = 30
const HALF_HEIGHT = (Math.sqrt(3) / 2) * HEX_RADIUS
const PADDING = 16

const DEFINITION = {
    orientation: MAP_ORIENTATION,
    dimensions: { xRadius: HEX_RADIUS, yRadius: HALF_HEIGHT }
}

// The map's hexes sit in printed columns, odd columns half a hex lower, from its axial coordinates.
const ORIGIN: Point = { x: PADDING + HEX_RADIUS, y: PADDING + HALF_HEIGHT }

export function hexCenter(hex: Pick<MapHex, 'coords'>): Point {
    const { center } = calculateHexGeometry(DEFINITION, hex.coords)
    return { x: ORIGIN.x + center.x, y: ORIGIN.y + center.y }
}

export function hexCorners(center: Point, radius = HEX_RADIUS): Point[] {
    return [0, 1, 2, 3, 4, 5].map((corner) => {
        const angle = (Math.PI / 3) * corner
        return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }
    })
}

export function hexPoints(center: Point, radius = HEX_RADIUS): string {
    return hexCorners(center, radius)
        .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ')
}

const CENTERS = MAP_HEXES.map(hexCenter)

export const BOARD_WIDTH = Math.max(...CENTERS.map((center) => center.x)) + HEX_RADIUS + PADDING
export const BOARD_HEIGHT = Math.max(...CENTERS.map((center) => center.y)) + HALF_HEIGHT + PADDING

// Text is placed on its alphabetic baseline, shifted to centre on a point in every browser.
export function centredBaseline(y: number, fontSize: number): number {
    return y + 0.35 * fontSize
}
