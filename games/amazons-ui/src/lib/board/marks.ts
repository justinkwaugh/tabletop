import type { Square } from '@tabletop/amazons'
import { pathOf, round, type BoardView } from './view.js'

// Each kind of mark is one path over all its squares, so a position with many choices adds a few
// elements, not one per square.

// The squares' faces, each inset `inset` of a square.
export function squaresPath(view: BoardView, squares: Iterable<Square>, inset = 0): string {
    return [...squares].map((square) => pathOf(view.squareCorners(square, inset))).join(' ')
}

// Each side of a square's face as its own path, so a dash pattern starts and ends at its corners.
export function edgesOf(view: BoardView, square: Square, inset = 0): string[] {
    const corners = view.squareCorners(square, inset)
    return corners.map((corner, index) => {
        const next = corners[(index + 1) % corners.length]
        return `M${round(corner.x)} ${round(corner.y)} L${round(next.x)} ${round(next.y)}`
    })
}
