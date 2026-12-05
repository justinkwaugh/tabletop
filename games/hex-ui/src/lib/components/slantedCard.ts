import { Edge } from '@tabletop/hex'

type Point = { x: number; y: number }

const round = (n: number) => Math.round(n * 100) / 100
const line = (points: readonly Point[]) =>
    `M${points.map((p) => `${round(p.x)} ${round(p.y)}`).join(' L')}`

// A card shaped like the board seen across, in pixels: long top and bottom, its ends slanting
// down to the right at the board's 60 degrees, `margin` clear all round so the edges' pipes stay
// inside its box. `slant` is how far each end leans across.
export function slantedCard(width: number, height: number, margin: number) {
    const w = width - 2 * margin
    const h = height - 2 * margin
    const slant = h / Math.sqrt(3)
    const topLeft = { x: margin, y: margin }
    const topRight = { x: margin + w - slant, y: margin }
    const bottomRight = { x: margin + w, y: margin + h }
    const bottomLeft = { x: margin + slant, y: margin + h }
    const ends: Record<Edge, [Point, Point]> = {
        [Edge.Top]: [topLeft, topRight],
        [Edge.Right]: [topRight, bottomRight],
        [Edge.Bottom]: [bottomRight, bottomLeft],
        [Edge.Left]: [bottomLeft, topLeft]
    }
    return {
        outline: `${line([topLeft, topRight, bottomRight, bottomLeft])} Z`,
        edges: Object.values(Edge).map((edge) => ({ edge, path: line(ends[edge]) })),
        slant
    }
}
