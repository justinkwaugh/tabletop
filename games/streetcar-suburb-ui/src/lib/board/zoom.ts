import { boardView } from './view.js'

const MOST_FIT = 2.5
const MOST_ZOOM = 4
// The widest the board may be drawn, in device pixels: docs/phone-rendering.md has MarraCash's
// 5,526 px as the size already known to crash-loop iPhones.
const MOST_DRAWN = 5500

export type ZoomLimits = { maxScale: number; maxFitScale: number }

// The same in either view, so a toggle never changes them.
export function zoomLimits(pixelRatio: number): ZoomLimits {
    const width = Math.max(boardView(false).frame.width, boardView(true).frame.width)
    const maxScale = Math.min(MOST_ZOOM, MOST_DRAWN / (pixelRatio * width))
    return { maxScale, maxFitScale: Math.min(MOST_FIT, maxScale) }
}
