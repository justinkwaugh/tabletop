import type { Point } from '@tabletop/common'
import { CELL, type BoardView } from './view.js'

// The arrow on an amazon's string, in squares from the foot of her base as she faces +x, +y
// towards the viewer and z up: art/amazonDesigns.ts NOCKED_ARROW, copied so the game reads it
// without the art. looks.spec.ts holds the copy to the art.
export const NOCKED_ARROW = {
    middle: { x: 0.2768, y: 0.1304, z: 1.1761 }
}
// art/catalog.ts FLAT_AMAZON: seen from straight above she is drawn this much larger.
export const FLAT_GROWTH = 1.25

// Where the middle of her nocked arrow shows, facing `heading` (one of the eight on screen): how
// far it lies across the board from her square's centre, and how high, in squares.
export function nockedArrowAt(view: BoardView, heading: number): { ground: Point; height: number } {
    const k = view.flat ? FLAT_GROWTH : 1
    const angle = (heading * Math.PI) / 4
    const { x, y, z } = NOCKED_ARROW.middle
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return {
        ground: { x: (x * c - y * s) * k * CELL, y: (x * s + y * c) * k * CELL * view.tilt },
        height: z * k
    }
}
