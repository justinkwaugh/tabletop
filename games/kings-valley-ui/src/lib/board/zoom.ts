import { Layout } from '@tabletop/kings-valley'
import { boardView } from './view.js'

// How far the board may be scaled up: to fit its space, and by zooming in.
const MOST_FIT = 2.5
const MOST_ZOOM = 4
// The widest the board may be drawn, in device pixels: docs/phone-rendering.md has MarraCash's
// 5,526 px as the size already known to crash-loop iPhones.
const MOST_DRAWN = 5500

export type ZoomLimits = { maxScale: number; maxFitScale: number }

// The scales the board may reach on a screen of `pixelRatio`, the same in every view so a toggle
// never changes them.
export function zoomLimits(layout: Layout, pixelRatio: number): ZoomLimits {
    const width = Math.max(
        ...[false, true].flatMap((flat) =>
            [false, true].map((upright) => boardView(layout, flat, false, upright).frame.width)
        )
    )
    const maxScale = Math.min(MOST_ZOOM, MOST_DRAWN / (pixelRatio * width))
    return { maxScale, maxFitScale: Math.min(MOST_FIT, maxScale) }
}
