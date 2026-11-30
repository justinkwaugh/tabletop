import { mapHex, type HexId } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter } from './boardGeometry.js'

export type BoardRect = { x: number; y: number; width: number; height: number }

// The box, in map units, around every ringed hex: what the map brings into view on a phone,
// where it rests at a cover fit that may leave rings off screen.
export function targetsRect(hexIds: readonly HexId[]): BoardRect | undefined {
    if (hexIds.length === 0) {
        return undefined
    }
    const centres = hexIds.map((hexId) => hexCenter(mapHex(hexId)))
    const xs = centres.map((centre) => centre.x)
    const ys = centres.map((centre) => centre.y)
    const x = Math.min(...xs) - HEX_RADIUS
    const y = Math.min(...ys) - HEX_RADIUS
    return {
        x,
        y,
        width: Math.max(...xs) + HEX_RADIUS - x,
        height: Math.max(...ys) + HEX_RADIUS - y
    }
}

// Whether the box, drawn at the scale, fits the view with the margin on every side: if so, the
// map can pan to show it whole; if not, it has to zoom out.
export function fitsInView(
    rect: BoardRect,
    scale: number,
    view: { width: number; height: number },
    margin: number
): boolean {
    return (
        rect.width * scale + 2 * margin <= view.width &&
        rect.height * scale + 2 * margin <= view.height
    )
}
