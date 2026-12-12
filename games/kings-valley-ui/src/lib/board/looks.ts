import { Color } from '@tabletop/common'
import { CellShape, Layout, type Side } from '@tabletop/kings-valley'
import type { BoardView } from './view.js'

export type PieceKind = 'king' | 'soldier'

export function pieceLook(kind: PieceKind, side: Side, flat: boolean): string {
    return `${kind}-${side === Color.White ? 'light' : 'dark'}${flat ? '-flat' : ''}`
}

export function pillarLook(flat: boolean): string {
    return `pillar${flat ? '-flat' : ''}`
}

// Boards that share a shape share their pictures: the two Labyrinths are one board.
export function boardKind(layout: Layout): string {
    switch (layout) {
        case Layout.Classic:
            return 'square-5'
        case Layout.Labyrinth:
        case Layout.MoonLabyrinth:
            return 'square-7'
        case Layout.Hex:
            return 'hex-5'
    }
}

export function boardTopLook(view: BoardView): string {
    return `board-top-${boardKind(view.layout)}`
}

export function boardShadowLook(view: BoardView): string {
    return `board-shadow-${boardKind(view.layout)}`
}

export const BOARD_KINDS: readonly { key: string; layout: Layout; shape: CellShape }[] = [
    { key: 'square-5', layout: Layout.Classic, shape: CellShape.Square },
    { key: 'square-7', layout: Layout.Labyrinth, shape: CellShape.Square },
    { key: 'hex-5', layout: Layout.Hex, shape: CellShape.Hex }
]
