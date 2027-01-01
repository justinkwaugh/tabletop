import type { Point } from '@tabletop/common'
import { visualClientRect } from '@tabletop/frontend-components'

export interface PieceSlot extends Point {
    readonly width: number
    /** In degrees. */
    readonly turn: number
}

function partsOver(piece: Element): HTMLElement[] {
    const parts: HTMLElement[] = []
    for (let part: Element | null = piece; part instanceof HTMLElement; part = part.parentElement) {
        parts.push(part)
    }
    return parts
}

/**
 * A carousel starts to slide to the card just read as that card goes back to it, so where it is now
 * is not its place.
 */
function atRest<T>(parts: readonly HTMLElement[], read: () => T): T {
    const slides = parts
        .flatMap((part) => part.getAnimations())
        .filter((slide) => slide instanceof CSSTransition)
        .map((slide) => ({ slide, now: slide.currentTime }))
    for (const { slide } of slides) {
        slide.currentTime = slide.effect?.getComputedTiming().endTime ?? slide.currentTime
    }
    const found = read()
    for (const { slide, now } of slides) {
        slide.currentTime = now
    }
    return found
}

/** A piece leaning in a fan, or lying on its side, is measured along its own edges. */
export function pieceSlotOf(piece: Element): PieceSlot {
    const parts = partsOver(piece)
    return atRest(parts, () => {
        const box = visualClientRect(piece)
        const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        const drawn = parts.reduce(
            ({ scale, turn }, part) => {
                const { transform, rotate } = getComputedStyle(part)
                const { a, b } = new DOMMatrixReadOnly(transform)
                return {
                    scale: scale * Math.hypot(a, b),
                    turn: turn + (Math.atan2(b, a) * 180) / Math.PI + (parseFloat(rotate) || 0)
                }
            },
            { scale: 1, turn: 0 }
        )
        const [own] = parts
        return {
            ...middle,
            width: own && drawn.turn !== 0 ? own.offsetWidth * drawn.scale : box.width,
            turn: drawn.turn
        }
    })
}
