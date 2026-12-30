import { type Point, pointyHexCoordsToCenterPoint } from '@tabletop/common'
import {
    ALL_SIDES,
    hexKey,
    linkEnds,
    neighborAt,
    type Hex,
    type Link,
    type Side
} from '@tabletop/cannes'

// The board's own units: a hex is 200 wide.
export const HEX_WIDTH = 200
export const HEX_HEIGHT = (HEX_WIDTH * 2) / Math.sqrt(3)
const HEX_RADII = { xRadius: HEX_WIDTH / 2, yRadius: HEX_HEIGHT / 2 }

export interface Box extends Point {
    width: number
    height: number
}

export function hexCenter(hex: Hex): Point {
    return pointyHexCoordsToCenterPoint(hex, HEX_RADII)
}

// The corner clockwise after each side: corner 0 lies between the east and southeast sides.
function corner(center: Point, side: Side, inset: number): Point {
    const angle = ((side * 60 + 30) * Math.PI) / 180
    const radius = HEX_HEIGHT / 2 - inset
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}

const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`

export function hexPath(hex: Hex, inset = 0): string {
    const center = hexCenter(hex)
    return `M${ALL_SIDES.map((side) => at(corner(center, side, inset))).join('L')}Z`
}

export function edgePath(hexes: readonly Hex[]): string {
    const inside = new Set(hexes.map(hexKey))
    return hexes
        .flatMap((hex) => {
            const center = hexCenter(hex)
            return ALL_SIDES.filter((side) => !inside.has(hexKey(neighborAt(hex, side)))).map(
                (side) => {
                    const before = ALL_SIDES[(side + 5) % 6]
                    return `M${at(corner(center, before, 0))}L${at(corner(center, side, 0))}`
                }
            )
        })
        .join('')
}

export interface Bar {
    middle: Point
    angle: number
}

export function barOf(link: Link): Bar {
    const [from, to] = linkEnds(link).map(hexCenter)
    return {
        middle: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
        angle: link.side * 60
    }
}

export function linkPath(link: Link): string {
    const [from, to] = linkEnds(link).map(hexCenter)
    const before = ALL_SIDES[(link.side + 5) % 6]
    const ends = [corner(from, before, 0), to, corner(from, link.side, 0)]
    return `M${at(from)}L${ends.map(at).join('L')}Z`
}

export function boxAround(hexes: readonly Hex[], margin: number): Box {
    const centers = hexes.map(hexCenter)
    const xs = centers.map(({ x }) => x)
    const ys = centers.map(({ y }) => y)
    const x = Math.min(...xs) - HEX_WIDTH / 2 - margin
    const y = Math.min(...ys) - HEX_HEIGHT / 2 - margin
    return {
        x,
        y,
        width: Math.max(...xs) + HEX_WIDTH / 2 + margin - x,
        height: Math.max(...ys) + HEX_HEIGHT / 2 + margin - y
    }
}

export interface Extent {
    width: number
    height: number
}

export interface Corners {
    left: Extent
    right: Extent
}

const SMALLEST = 0.7
const SCALES = 30
const SHIFTS = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1]

// The box with room added at its sides, so that shown whole and centered, never larger than maxScale,
// it is as large as it can be with the corners off the middle of every hex.
export function boxClearOf(
    corners: Corners,
    hexes: readonly Hex[],
    box: Box,
    { width, height }: Extent,
    maxScale: number
): Box {
    if (width <= 0 || height <= 0) return box
    const centers = hexes.map(hexCenter)
    const full = Math.min(width / box.width, height / box.height, maxScale)
    for (let step = 0; step <= SCALES; step += 1) {
        const scale = full * (1 - ((1 - SMALLEST) * step) / SCALES)
        const reach = HEX_WIDTH * 0.3
        const slackX = (width / scale - box.width) / 2
        const slackY = (height / scale - box.height) / 2
        const middleX = box.x + box.width / 2
        const middleY = box.y + box.height / 2
        for (const down of SHIFTS.filter((shift) => shift >= 0)) {
            for (const right of SHIFTS) {
                const movedX = right * slackX
                const movedY = down * slackY
                const isFree = centers.every(({ x, y }) => {
                    const top = (y - middleY + movedY - reach) * scale + height / 2
                    const left = (x - middleX + movedX - reach) * scale + width / 2
                    const end = left + 2 * reach * scale
                    return (
                        (top >= corners.left.height || left >= corners.left.width) &&
                        (top >= corners.right.height || end <= width - corners.right.width)
                    )
                })
                if (!isFree) continue
                return {
                    x: box.x - Math.max(movedX, 0) * 2,
                    y: box.y - movedY * 2,
                    width: box.width + Math.abs(movedX) * 2,
                    height: box.height + movedY * 2
                }
            }
        }
    }
    return box
}
