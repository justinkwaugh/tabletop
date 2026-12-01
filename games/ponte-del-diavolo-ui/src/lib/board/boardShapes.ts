import { BoardView, pathOf, RIM_HEIGHT, RIM_WIDTH, type Point } from './view.js'

// How far below the water the table lies: the board's thickness under the water.
export const BASE_DEPTH = 0.22

export type RimPart = { d: string; kind: 'top' | 'wall' | 'front' }

// The board as one view shows it: the water, its grid, and the rim round it, split into what
// lies behind the pieces and the near strip drawn in front of them.
export type BoardShapes = {
    water: string
    grid: string
    behind: RimPart[]
    inFront: RimPart[]
    shadow: string
}

export function boardShapes(view: BoardView): BoardShapes {
    const n = view.side
    const r = RIM_WIDTH
    const inner = (h: number) => [
        view.at(0, 0, h),
        view.at(n, 0, h),
        view.at(n, n, h),
        view.at(0, n, h)
    ]
    const outer = (h: number) => [
        view.at(-r, -r, h),
        view.at(n + r, -r, h),
        view.at(n + r, n + r, h),
        view.at(-r, n + r, h)
    ]
    const innerTop = inner(RIM_HEIGHT)
    const outerTop = outer(RIM_HEIGHT)
    // The rim's four strips, each between an outer and an inner side.
    const strips = [0, 1, 2, 3].map((i) => {
        const j = (i + 1) % 4
        const points = [outerTop[i], outerTop[j], innerTop[j], innerTop[i]]
        const middle = (outerTop[i].y + outerTop[j].y) / 2
        return { points, middle, i, j }
    })
    const nearest = strips.reduce((best, strip) => (strip.middle > best.middle ? strip : best))
    const farthest = strips.reduce((best, strip) => (strip.middle < best.middle ? strip : best))
    const water = inner(0)
    // The whole rim as one shape, so its corners show no seams; the near strip is drawn again
    // over the pieces.
    const behind: RimPart[] = [{ d: `${pathOf(outerTop)} ${pathOf(innerTop)}`, kind: 'top' }]
    const inFront: RimPart[] = [{ d: pathOf(nearest.points), kind: 'top' }]
    if (!view.flat) {
        // The far strip's inner side, facing you over the water.
        const { i, j } = farthest
        behind.unshift({
            d: pathOf([water[i], water[j], innerTop[j], innerTop[i]]),
            kind: 'wall'
        })
        // The board's near side, down to the table.
        const base = outer(-BASE_DEPTH)
        inFront.push({
            d: pathOf([outerTop[nearest.i], outerTop[nearest.j], base[nearest.j], base[nearest.i]]),
            kind: 'front'
        })
    }

    const lines: string[] = []
    for (let k = 1; k < n; k += 1) {
        lines.push(segment(view.at(k, 0), view.at(k, n)), segment(view.at(0, k), view.at(n, k)))
    }
    const shadowAt = (grow: number) =>
        pathOf([
            view.at(-r - grow, -r - grow, -BASE_DEPTH),
            view.at(n + r + grow, -r - grow, -BASE_DEPTH),
            view.at(n + r + grow, n + r + grow, -BASE_DEPTH),
            view.at(-r - grow, n + r + grow, -BASE_DEPTH)
        ])
    return { water: pathOf(water), grid: lines.join(' '), behind, inFront, shadow: shadowAt(0.05) }
}

function segment(a: Point, b: Point): string {
    return `M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}
