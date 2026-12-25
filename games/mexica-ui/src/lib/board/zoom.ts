import type { BoardView, Space } from './view.js'

const MOST_FIT = 1.5
const MOST_ZOOM = 4
// However large the space, a desktop zooms the board to this many times its size there.
const LEAST_ZOOM = 2
// docs/phone-rendering.md: the most screen pixels a zoomed board is drawn at, a picture 5500 wide
// in the shape of the printed board.
const MOST_DRAWN = 5500 * 2800

export type ZoomLimits = { maxScale: number; maxFitScale: number }

// How far the board zooms in a space the lake fills: the whole picture grows with the zoom, on
// phones and tablets (`touchscreen`) never past what they can hold.
export function zoomLimits(
    pixelRatio: number,
    touchscreen: boolean,
    view: BoardView,
    space: Space | undefined
): ZoomLimits {
    if (space === undefined) return { maxScale: MOST_ZOOM, maxFitScale: MOST_FIT }
    const drawn = space.width * space.height * pixelRatio ** 2
    const zoom = Math.max(touchscreen ? 1 : LEAST_ZOOM, Math.sqrt(MOST_DRAWN / drawn))
    return {
        maxScale: Math.min(MOST_ZOOM, view.scaleIn(space, MOST_FIT) * zoom),
        maxFitScale: MOST_FIT
    }
}
