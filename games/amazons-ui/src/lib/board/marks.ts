import type { Square } from '@tabletop/amazons'
import type { Point } from '@tabletop/common'
import { pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its squares, so a position with many choices adds a few
// elements, not one per square.

// The squares' faces, each inset `inset` of a square.
export function squaresPath(view: BoardView, squares: Iterable<Square>, inset = 0): string {
    return [...squares].map((square) => pathOf(view.squareCorners(square, inset))).join(' ')
}

// A square's face outlined in dashes, `dashes` to a side with a gap between each, as one path.
// The dashes at either end of a side are halves of an L round the corner, so every corner is
// drawn whole however the stroke is joined and capped.
export function dashedOutline(view: BoardView, square: Square, inset = 0, dashes = 5): string {
    const corners = view.squareCorners(square, inset)
    // A dash and a gap are each this much of a side.
    const step = 1 / (2 * dashes - 1)
    const along = (from: Point, to: Point, t: number) =>
        `${round(from.x + (to.x - from.x) * t)} ${round(from.y + (to.y - from.y) * t)}`
    return corners
        .flatMap((corner, index) => {
            const previous = corners[(index + corners.length - 1) % corners.length]
            const next = corners[(index + 1) % corners.length]
            const bracket = `M${along(previous, corner, 1 - step)} L${along(corner, next, 0)} L${along(corner, next, step)}`
            const middle = Array.from(
                { length: dashes - 2 },
                (_, k) =>
                    `M${along(corner, next, (2 * k + 2) * step)} L${along(corner, next, (2 * k + 3) * step)}`
            )
            return [bracket, ...middle]
        })
        .join(' ')
}
