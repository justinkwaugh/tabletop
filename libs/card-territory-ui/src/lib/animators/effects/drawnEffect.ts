import type { BoardView } from '../../board/view.js'

// A shading by colours and how far along each is: from one edge of a shape to the other, at an angle
// from left to right in degrees, or outward from a bright spot, as a ball is lit.
export type Shade = {
    angle?: number
    round?: { x: number; y: number; r?: number }
    stops: readonly (readonly [at: number, color: string])[]
}

// One of a flavour's own shapes: its fill, plain or shaded, and its outline.
export type Ink = {
    fill?: string | Shade
    stroke?: string
    width?: number
    // Lying on the table, under the pyramids.
    under?: boolean
    // Lying on the card there, under one that slides in over it, as well as under the pyramids.
    beneath?: boolean
}

// Draws one of the flavour's inks, by number, afresh: SVG path data in the board's units, how opaque
// it is, and how wide its stroke, if not as the ink has it.
export type Pen = (ink: number, d: string, opacity?: number, width?: number) => void

// Lays one of a flavour's card backs: its middle, how wide it is in the board's units, and its turn
// in degrees; or puts it away.
export type LayBack = (
    index: number,
    laid?: { x: number; y: number; width: number; turn: number; opacity?: number }
) => void

// A flavour: its inks, and how they are drawn at each moment, in plain shapes without filters
// (docs/phone-rendering.md). The board waits `lead` before it moves, and a card that takes the place
// of another sets off `hold` later than it would.
export type DrawnEffect = {
    kind: 'drawn'
    length: number
    lead?: number
    hold?: number
    // Its shapes, in the order they are drawn: those from `backsAt` on over its card backs.
    inks: readonly Ink[]
    backsAt?: number
    // The backs of cards it shows, as the player's own cards have them, each edged in a colour if
    // given one.
    backs?: readonly { edge?: string }[]
    draw(t: number, pen: Pen, view: BoardView, lay: LayBack): void
}

// Several flavours played at once, as one, the later over the earlier.
export function together(effects: readonly DrawnEffect[]): DrawnEffect {
    return {
        kind: 'drawn',
        length: Math.max(0, ...effects.map(({ length }) => length)),
        inks: effects.flatMap(({ inks }) => inks),
        draw(t, pen, view, lay) {
            let before = 0
            for (const effect of effects) {
                const first = before
                const own: Pen = (ink, ...drawn) => pen(first + ink, ...drawn)
                effect.draw(t, own, view, lay)
                before += effect.inks.length
            }
        }
    }
}

// One ink of a flavour as it stands at a moment.
export type StillInk = { ink: Ink; d: string; opacity: number; width?: number }

// A flavour as it stands `t` in, for the board to go on showing once it has played.
export function stillOf(effect: DrawnEffect, t: number, view: BoardView): StillInk[] {
    const drawn: StillInk[] = []
    const pen: Pen = (index, d, opacity = 1, width) => {
        const ink = effect.inks[index]
        if (ink && d !== '' && opacity > 0) drawn[index] = { ink, d, opacity, width }
    }
    effect.draw(t, pen, view, () => {})
    return drawn.flat()
}
