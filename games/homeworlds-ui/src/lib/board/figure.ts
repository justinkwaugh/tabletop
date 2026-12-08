import { pieceSize, type PyramidSize } from '@tabletop/homeworlds'
import { solid, type PyramidPose } from './pyramid.js'
import { project, TILTED_VIEW } from './view.js'

// Pyramids drawn off the board, seen from the near side of the table, and the room they take.

export const FIGURE_VIEW = TILTED_VIEW
// A ship lying and pointing right, its tip turned a little away across the table.
export const FIGURE_SHIP: PyramidPose = { kind: 'ship', heading: Math.PI / 2 - 0.3 }
// Room round the pieces for their outlines.
const PAD = 2

export type FigurePiece = { size: PyramidSize; pose: PyramidPose; x?: number }

export function figureBounds(pieces: readonly FigurePiece[]): {
    left: number
    top: number
    width: number
    height: number
} {
    const points = pieces.flatMap(({ size, pose, x = 0 }) => {
        const { base, apex } = solid(size, pose)
        return [...base, apex].map((corner) => {
            const point = project(FIGURE_VIEW, corner)
            return { x: point.x + x, y: point.y }
        })
    })
    const left = Math.min(...points.map((point) => point.x)) - PAD
    const top = Math.min(...points.map((point) => point.y)) - PAD
    const right = Math.max(...points.map((point) => point.x)) + PAD
    const bottom = Math.max(...points.map((point) => point.y)) + PAD
    return { left, top, width: right - left, height: bottom - top }
}

export function figurePiece(piece: number, pose: PyramidPose): FigurePiece {
    return { size: pieceSize(piece), pose }
}
