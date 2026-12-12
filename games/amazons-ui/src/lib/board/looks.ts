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

// The crater an arrow leaves in its square, as this view sees it: one for each way an arrow can
// lean, in the stone the board's picture shows there (a quarter turn swaps which squares are
// dark on screen, as boardTopLook's pictures do).
export function craterLook(dark: boolean, heading: number, flat: boolean): string {
    return `crater-${dark ? 'dark' : 'pale'}-${heading}${flat ? '-flat' : ''}`
}

export function craterLookAt(view: BoardView, from: Square, square: Square): string {
    const { column, row } = view.screenCell(square)
    const dark = (column + row + (view.quarterTurns % 2)) % 2 === 1
    return craterLook(dark, headingOf(view, from, square), view.flat)
}

export function boardTopLook(view: BoardView): string {
    return `board-top-${view.quarterTurns % 2}${view.flat ? '-flat' : ''}`
}

// The wall's shadow over the squares, laid over the craters as well as the board's top.
export function wallShadeLook(view: BoardView): string {
    return `board-shade${view.flat ? '-flat' : ''}`
}
