import type { Point } from '@tabletop/common'
import { CardBox } from '$lib/utils/cardShape.js'

export const DeckWidth = { desk: 58, phone: 38 } as const
export const DeckClear = 6
const Slope = 3

export interface Box {
    readonly left: number
    readonly top: number
    readonly width: number
    readonly height: number
}

type Edges = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

const tallOf = (width: number) => (width * CardBox.height) / CardBox.width

export function deckBox(
    width: number,
    {
        board,
        view,
        zoomRow
    }: { readonly board: Edges; readonly view: Edges; readonly zoomRow?: Edges }
): Box {
    const height = tallOf(width)
    const foot = Math.min(
        board.bottom,
        view.bottom - DeckClear,
        (zoomRow?.top ?? view.bottom) - DeckClear
    )
    return {
        left: Math.max(board.left, view.left) + DeckClear,
        top: foot - height,
        width,
        height
    }
}

export function besideDeck({ left, top, width, height }: Box): Point {
    const apart = (height + DeckClear) / Slope
    return { x: left + width * 1.5 + apart, y: top + height / 2 }
}

export function lowestClear(x: number, width: number, boxes: readonly Box[]): number {
    const tall = tallOf(width)
    return Math.min(
        ...boxes.map((box) => {
            const apart = Math.max(
                0,
                box.left - (x + width / 2),
                x - width / 2 - (box.left + box.width)
            )
            return box.top - DeckClear - tall / 2 + apart * Slope
        })
    )
}
