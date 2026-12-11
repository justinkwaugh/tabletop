import { Color } from '@tabletop/common'
import type { AmazonColor, Square } from '@tabletop/amazons'
import type { BoardView } from './view.js'

// The eight ways an arrow can lean back towards where it came from, as the screen shows the
// board's plan: dx to the right, dy towards you.
export const ARROW_HEADINGS: readonly { dx: number; dy: number }[] = Array.from(
    { length: 8 },
    (_, k) => ({
        dx: Math.round(Math.cos((k * Math.PI) / 4) * 1000) / 1000,
        dy: Math.round(Math.sin((k * Math.PI) / 4) * 1000) / 1000
    })
)

export const FLYING_ARROW = 'arrow-flying'

export function amazonLook(color: AmazonColor, flat: boolean): string {
    return `amazon-${color === Color.White ? 'white' : 'black'}${flat ? '-flat' : ''}`
}

export function arrowLook(heading: number, flat: boolean): string {
    return `arrow-${heading}${flat ? '-flat' : ''}`
}

// The heading an arrow landing on `to` leans back along, towards the amazon on `from` that shot
// it, in this view.
export function headingOf(view: BoardView, from: Square, to: Square): number {
    const a = view.centre(to)
    const b = view.centre(from)
    const angle = Math.atan2((b.y - a.y) / view.tilt, b.x - a.x)
    return (Math.round(angle / (Math.PI / 4)) + 8) % 8
}

export function boardTopLook(view: BoardView): string {
    return `board-top-${view.quarterTurns % 2}`
}
