import type { BoundingBox, Point } from '@tabletop/common'
import type { KeptWhole } from './heldMap.js'
import { SamePlace } from './heldPlace.js'

export function mostKept(
    boxes: readonly (readonly KeptWhole[])[],
    kept: readonly KeptWhole[],
    holds: (kept: readonly KeptWhole[]) => boolean
): readonly KeptWhole[] {
    const [rooms, ...rest] = boxes
    if (!rooms) {
        return kept
    }
    let most: readonly KeptWhole[] = []
    for (const one of rooms) {
        const now = [...kept, one]
        const found = holds(now) ? mostKept(rest, now, holds) : []
        if (found.length === kept.length + boxes.length) {
            return found
        }
        most = found.length > most.length ? found : most
    }
    // Without this one, one fewer at most is kept.
    const without = most.length === kept.length + rest.length ? [] : mostKept(rest, kept, holds)
    return most.length >= without.length ? most : without
}

/** In px: a picked ring is drawn taller than the slide takes it to be. */
export const MeasuredOff = 1.5

/** In px. */
export const Nudge = MeasuredOff + 0.5

export interface PopupSlide {
    readonly corner: Point
    readonly far: number
    readonly picked: number
    readonly kept: number
    readonly stands: BoundingBox
    readonly covers: number
    readonly turns: boolean
}

const isAslant = ({ x, y, width, height }: BoundingBox): boolean =>
    (x > 0 || x + width < 0) && (y > 0 || y + height < 0)

export function isBetter(one: PopupSlide, other: PopupSlide): boolean {
    const ranks = ({ stands, covers, turns, picked, kept, far }: PopupSlide) => [
        covers,
        turns ? 1 : 0,
        isAslant(stands) ? 1 : 0,
        -picked,
        -kept,
        far
    ]
    const others = ranks(other)
    return (
        (ranks(one)
            .map((rank, at) => rank - others[at])
            .find((by) => Math.abs(by) >= SamePlace) ?? 0) < 0
    )
}
